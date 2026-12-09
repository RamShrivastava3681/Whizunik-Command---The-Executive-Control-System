import { createHash, randomUUID } from "node:crypto";
import { config } from "../config.js";
import * as db from "../dynamodb.js";
import { isDemoMode } from "../lib/demo-context.js";
import type { MarketplaceAmazonOrder } from "../models/marketplace-amazon-order.js";
import type { GoodsDispatch } from "../models/goods-dispatch.js";
import type { GoodsSalesOrder } from "../models/goods-sales-order.js";
import { buildEntry } from "../models/doc-timeline.js";
import { amazonSpApi, type AmazonShipmentPayload } from "./amazon-spapi.service.js";

type State = "queued" | "sending" | "failed" | "unknown" | "accepted";
type ShippingDetails = { courier: string; awb: string; carrierCode: string };
export type ConfirmationInput = Partial<ShippingDetails> & { independentShipping?: boolean };
type Receipt = { httpStatus: number; requestId: string | null };
type Sender = (orderId: string, payload: AmazonShipmentPayload, clientId: string) => Promise<Receipt>;
const liveSender: Sender = (orderId, payload, clientId) => amazonSpApi.confirmShipment(orderId, payload, clientId);
const queuePk = (clientId: string) => `AMAZON_SHIPMENT_QUEUE#${clientId}`;
const leaseMs = 5 * 60_000;
export class ConfirmationConflict extends Error {}

function enabled(clientId: string) {
  return !isDemoMode() && config.amazon.shipmentWritesEnabled && config.amazon.sharedClientId === clientId && !!config.amazon.marketplaceId;
}

export function buildShipmentJob(clientId: string, salesOrderId: string, source: MarketplaceAmazonOrder,
  dispatch: { id: string; courier: string; awb: string; requestedAt: string },
  items: AmazonShipmentPayload["packageDetail"]["orderItems"], independentShipping: boolean, carrierCode = "") {
  const reference = (parseInt(createHash("sha256").update(dispatch.id).digest("hex").slice(0, 8), 16) % 2147483646 + 1).toString();
  return {
    pk: queuePk(clientId), sk: salesOrderId, entityType: "AmazonShipmentConfirmationJob", revision: randomUUID(),
    salesOrderId, clientId, orderId: source.amazonOrderId, sourceId: source.id, dispatchId: dispatch.id,
    marketplaceId: source.shipmentSource?.marketplaceId ?? "", shipDate: dispatch.requestedAt,
    items, packageReferenceId: reference, courier: dispatch.courier, awb: dispatch.awb, carrierCode: carrierCode.trim(),
    independentShipping, automatic: enabled(clientId) && independentShipping && !!carrierCode.trim(),
    state: "queued" as State, attemptId: "", attemptNumber: 0, startedAt: "", error: null as string | null,
    requestId: null as string | null,
  };
}
type DeliveryObservation = {
  outcome: "delivered" | "waiting" | "review" | "error"; checkedAt: string; message: string; packageStatus: string | null;
};
type Job = ReturnType<typeof buildShipmentJob> & { delivery?: DeliveryObservation; deliveryLeaseUntil?: number };

const deliveryEnabled = (clientId: string) => !isDemoMode() && config.amazon.deliveryReadsEnabled &&
  config.amazon.sharedClientId === clientId && !!config.amazon.marketplaceId;

function field(value: string | undefined, fallback: string, label: string) {
  const text = value ?? fallback;
  if (typeof text !== "string" || !text.trim() || text.length > 100 || /[\u0000-\u001f\u007f]/.test(text)) {
    throw new ConfirmationConflict(`Enter a valid ${label}`);
  }
  return text.trim();
}

const nextDate = (previous: string) => new Date(Math.max(Date.now(), Date.parse(previous) + 1)).toISOString();
const attemptPk = (job: Job) => `AMAZON_SHIPMENT_ATTEMPTS#${job.clientId}#${job.salesOrderId}`;

export async function shipmentConfirmationStatus(clientId: string, id: string) {
  const job = await db.getItem(queuePk(clientId), id, true) as Job | null;
  return { enabled: enabled(clientId), hasSnapshot: !!job, state: job?.state ?? null,
    deliveryEnabled: deliveryEnabled(clientId), delivery: job?.delivery ?? null,
    courier: job?.courier ?? "", awb: job?.awb ?? "", carrierCode: job?.carrierCode ?? "",
    error: job?.error ?? null, requestId: job?.requestId ?? null, attempts: job?.attemptNumber ?? 0 };
}

/** The job and item IDs are frozen at handoff. Only a definite rejection permits a tracking correction.
 * A crash after sending always replays the same package reference and payload, never a second stock debit. */
export async function processShipmentConfirmation(clientId: string, id: string, actor: string,
  input: ConfirmationInput = {}, send: Sender = liveSender) {
  if (!enabled(clientId)) throw new ConfirmationConflict("Live shipment confirmation is disabled or the order does not belong to the configured seller");
  const job = await db.getItem(queuePk(clientId), id, true) as Job | null;
  if (!job) throw new ConfirmationConflict("No immutable item snapshot for this dispatch. Reconcile it manually; no shipment sent.");
  if (job.state === "accepted") return { state: job.state, error: null, requestId: job.requestId };
  if (job.state === "sending" && Date.now() - Date.parse(job.startedAt) < leaseMs) {
    throw new ConfirmationConflict("A shipment confirmation is already in progress");
  }
  if (!job.independentShipping && input.independentShipping !== true) throw new ConfirmationConflict("Confirm this is an independently shipped parcel, not Buy Shipping, Easy Ship or Ship+");
  const courier = field(input.courier, job.courier, "carrier name");
  const awb = field(input.awb, job.awb, "tracking number");
  const carrierCode = field(input.carrierCode, job.carrierCode, "Amazon carrier code (Other only for an unlisted carrier)");
  if ((job.state === "sending" || job.state === "unknown") && (courier !== job.courier || awb !== job.awb || carrierCode !== job.carrierCode)) {
    throw new ConfirmationConflict("Previous result is unconfirmed. Retry the identical package or reconcile with Amazon before editing tracking.");
  }
  const [so, note, source] = await Promise.all([
    db.getItem(`GOODS_SO#${id}`, undefined, true) as Promise<GoodsSalesOrder | null>,
    db.getItem(`GOODS_DISPATCH#${job.dispatchId}`, undefined, true) as Promise<GoodsDispatch | null>,
    db.getItem(`MARKETPLACE_AMAZON_ORDER#${job.sourceId}`, undefined, true) as Promise<MarketplaceAmazonOrder | null>,
  ]);
  if (!so || !note || !source || so.clientId !== clientId || note.clientId !== clientId || source.clientId !== clientId ||
      so.marketplaceHold !== "consumed" || so.marketplaceDispatch?.id !== note.id || note.goodsSalesOrderId !== id ||
      !note.stockDebited || note.externalOrderId !== job.orderId || so.externalOrderId !== job.orderId || source.amazonOrderId !== job.orderId ||
      !["dispatch_requested", "dispatch_failed"].includes(so.workflowStatus ?? "")) throw new ConfirmationConflict("Dispatch is not eligible; check the current order, note and cancellation status");
  const meta = source.shipmentSource;
  if (!meta || meta.marketplaceId !== config.amazon.marketplaceId || job.marketplaceId !== meta.marketplaceId || meta.channel !== "MFN" ||
      meta.easyShip || meta.status !== "Unshipped" || source.amazonOrderStatus !== "Pending" || source.fulfilmentType === "EasyShip") {
    throw new ConfirmationConflict("Sync and check the Amazon order: only an Unshipped, merchant-fulfilled order in the configured marketplace is eligible");
  }
  const payload: AmazonShipmentPayload = { marketplaceId: job.marketplaceId, packageDetail: {
    packageReferenceId: job.packageReferenceId, carrierCode, carrierName: courier, trackingNumber: awb,
    shipDate: job.shipDate, orderItems: job.items,
  } };
  const attemptId = randomUUID();
  const startedAt = new Date().toISOString();
  const claimed: Job = { ...job, state: "sending", revision: randomUUID(), attemptId, attemptNumber: job.attemptNumber + 1,
    courier, awb, carrierCode, independentShipping: true, startedAt, error: null };
  const audit = { pk: attemptPk(job), sk: attemptId, entityType: "AmazonShipmentConfirmationAttempt",
    clientId, orderId: job.orderId, dispatchId: note.id, actor, startedAt, state: "sending", payload };
  const claimedOrder = { ...so, updatedAt: nextDate(so.updatedAt), workflowStatus: "dispatch_requested",
    shipmentConfirmation: { state: "sending", requestId: null, error: null }, nextRequiredAction: "Await Amazon acknowledgement" };
  const claimedOk = await db.transactReplacements([
    { item: claimed, expected: { revision: job.revision } }, { item: audit, expected: null },
    { item: claimedOrder, expected: { status: so.status, updatedAt: so.updatedAt } },
  ], [{ pk: source.pk, sk: source.sk, expected: { updatedAt: source.updatedAt, amazonOrderStatus: "Pending" } }]);
  if (!claimedOk) throw new ConfirmationConflict("Order or confirmation changed. Refresh before retrying.");

  let state: "accepted" | "failed" | "unknown";
  let error: string | null = null;
  let requestId: string | null = null;
  let httpStatus: number | null = null;
  try {
    const receipt = await send(job.orderId, payload, clientId);
    httpStatus = receipt.httpStatus;
    requestId = receipt.requestId;
    if (httpStatus !== 204) throw new Error(`Unexpected Amazon HTTP ${httpStatus}; acceptance is not confirmed`);
    state = "accepted";
  } catch (err: any) {
    httpStatus = typeof err?.status === "number" ? err.status : httpStatus;
    requestId = err?.amazonRequestId ?? requestId;
    state = httpStatus !== null && httpStatus >= 400 && httpStatus < 500 && httpStatus !== 408 ? "failed" : "unknown";
    error = String(err?.amazonError || err?.message || "Amazon response unavailable").slice(0, 4096);
  }
  // Do not re-send if another write wins while saving the acknowledgement.
  for (let retry = 0; retry < 4; retry++) {
    const [current, currentNote] = await Promise.all([
      db.getItem(so.pk, so.sk, true) as Promise<GoodsSalesOrder | null>,
      db.getItem(note.pk, note.sk, true) as Promise<GoodsDispatch | null>,
    ]);
    if (!current?.marketplaceDispatch || !currentNote) break;
    const timestamp = nextDate(current.updatedAt);
    const review = current.workflowStatus === "return_review_required";
    const finished = { ...current, updatedAt: timestamp, shipmentConfirmation: { state, requestId, error },
      marketplaceDispatch: { ...current.marketplaceDispatch, courier, awb },
      ...(!review ? { workflowStatus: state === "accepted" ? "dispatched" : state === "failed" ? "dispatch_failed" : "dispatch_requested",
        status: state === "accepted" ? "fully_dispatched" : current.status,
        nextRequiredAction: state === "accepted" ? "Await Amazon delivery status" : state === "failed" ? "Correct tracking and retry" : "Reconcile or retry the same package" } : {}),
    };
    const saved = await db.transactReplacements([
      { item: { ...claimed, revision: randomUUID(), state, requestId, error }, expected: { revision: claimed.revision } },
      { item: { ...audit, state, completedAt: timestamp, requestId, error, httpStatus }, expected: { state: "sending" } },
      { item: finished, expected: { updatedAt: current.updatedAt, status: current.status } },
      { item: { ...currentNote, updatedAt: nextDate(currentNote.updatedAt), transporterName: courier, trackingNumber: awb,
        marketplaceConfirmationStatus: state === "unknown" ? "pending" : state,
        ...(state === "accepted" ? { shippingStatus: "dispatched", shippingStatusAt: timestamp, shippingStatusBy: "Amazon SP-API", shippingNotes: "Shipment confirmed by Amazon" } : {}) },
        expected: { updatedAt: currentNote.updatedAt } },
    ]);
    if (saved) return { state, requestId, error };
  }
  throw new ConfirmationConflict("The Amazon outcome could not be committed. Reconcile or retry the same package after the in-flight lease expires.");
}

/** Existing disabled-period orders never get swept into live shipping on flag activation. */
export async function drainShipmentQueue(clientId: string) {
  if (!enabled(clientId)) return;
  let cursor: Record<string, any> | undefined;
  let count = 0;
  do {
    const page = await db.queryByPk(queuePk(clientId), { exclusiveStartKey: cursor, limit: 100 });
    for (const job of page.items as Job[]) {
      if (!job.automatic || job.state !== "queued") continue;
      try {
        await processShipmentConfirmation(clientId, job.salesOrderId, "Amazon sync");
      } catch (err) {
        // A cancelled/stale order should not block later parcels. No stock mutation here.
        if (!(err instanceof ConfirmationConflict)) throw err;
        continue;
      }
      if (++count >= 20) return;
    }
    cursor = page.lastKey;
  } while (cursor);
}

type DeliveryReader = (orderId: string, clientId: string) => Promise<unknown>;

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function packageEvidence(job: Job, response: unknown, checkedAt: string): DeliveryObservation {
  const order = record(record(response).order);
  const channel = record(order.salesChannel);
  const observation = (outcome: DeliveryObservation["outcome"], message: string, status?: string): DeliveryObservation =>
    ({ outcome, message, checkedAt, packageStatus: status ?? null });
  if (order.orderId !== job.orderId || channel.channelName !== "AMAZON" || channel.marketplaceId !== job.marketplaceId) {
    return observation("review", "Amazon order or marketplace does not match the dispatch.");
  }
  if (["CANCELLED", "CANCELED", "RETURNED", "REFUNDED"].includes(String(record(order.fulfillment).fulfillmentStatus))) {
    return observation("review", "Amazon reports a cancellation or return. Delivery needs reconciliation.");
  }
  if (!Array.isArray(order.packages) || !order.packages.length) return observation("waiting", "Amazon has not reported a package yet.");
  // This workflow dispatches one whole parcel, never a partial or split shipment.
  if (order.packages.length !== 1) return observation("review", "Multiple packages reported; reconcile this single-parcel dispatch.");
  const parcel = record(order.packages[0]);
  if (parcel.packageReferenceId !== job.packageReferenceId || parcel.trackingNumber !== job.awb) {
    return observation("review", "Package reference or AWB does not match the accepted shipment.");
  }
  if (parcel.packageItems !== undefined) {
    const remaining = new Map(job.items.map((item) => [item.orderItemId, item.quantity]));
    if (!Array.isArray(parcel.packageItems) || parcel.packageItems.some((value) => {
      const item = record(value);
      if (typeof item.orderItemId !== "string" || !remaining.has(item.orderItemId) || remaining.get(item.orderItemId) !== item.quantity) return true;
      remaining.delete(item.orderItemId);
      return false;
    }) || remaining.size !== 0) return observation("review", "Package items do not match the full dispatched parcel.");
  }
  const status = record(parcel.packageStatus);
  const primary = typeof status.status === "string" ? status.status : "";
  if (primary === "DELIVERED" && (!status.detailedStatus || status.detailedStatus === "DELIVERED")) {
    return observation("delivered", "Amazon reports this parcel delivered to its final destination.", primary);
  }
  if (["PENDING", "SHIPPED", "IN_TRANSIT"].includes(primary) &&
      !["RETURNING_TO_SELLER", "RETURNED_TO_SELLER", "REJECTED_BY_BUYER", "LOST", "DAMAGED", "UNDELIVERABLE", "LABEL_CANCELLED"].includes(String(status.detailedStatus))) {
    return observation("waiting", `Amazon package status: ${primary}.`, primary);
  }
  return observation("review", "No unambiguous final delivery confirmation; check the parcel status with Amazon.", primary);
}

export async function checkAmazonDelivery(clientId: string, id: string, actor: string,
  read: DeliveryReader = (orderId, client) => amazonSpApi.getOrderPackages(orderId, client)): Promise<DeliveryObservation> {
  if (!deliveryEnabled(clientId)) throw new ConfirmationConflict("Amazon delivery reads are disabled or the shared seller does not match");
  const job = await db.getItem(queuePk(clientId), id, true) as Job | null;
  if (!job || job.state !== "accepted" || job.clientId !== clientId || job.salesOrderId !== id || job.marketplaceId !== config.amazon.marketplaceId) {
    throw new ConfirmationConflict("An Amazon-accepted shipment for this seller and marketplace is required");
  }
  if (job.delivery?.outcome === "delivered") return job.delivery;
  if ((job.deliveryLeaseUntil ?? 0) > Date.now()) throw new ConfirmationConflict("Delivery check already in progress");
  const [so, note, source] = await Promise.all([
    db.getItem(`GOODS_SO#${id}`, undefined, true) as Promise<GoodsSalesOrder | null>,
    db.getItem(`GOODS_DISPATCH#${job.dispatchId}`, undefined, true) as Promise<GoodsDispatch | null>,
    db.getItem(`MARKETPLACE_AMAZON_ORDER#${job.sourceId}`, undefined, true) as Promise<MarketplaceAmazonOrder | null>,
  ]);
  if (!so || !note || so.clientId !== clientId || note.clientId !== clientId || so.marketplaceHold !== "consumed" ||
      so.workflowStatus !== "dispatched" || so.shipmentConfirmation?.state !== "accepted" || note.goodsSalesOrderId !== id ||
      so.marketplaceDispatch?.id !== note.id || so.externalOrderId !== job.orderId || note.externalOrderId !== job.orderId ||
      note.marketplaceConfirmationStatus !== "accepted" || note.shippingStatus !== "dispatched" || note.trackingNumber !== job.awb ||
      so.marketplaceDispatch.awb !== job.awb || !note.stockDebited || note.status !== "confirmed" ||
      (source && (source.clientId !== clientId || source.amazonOrderId !== job.orderId ||
        ["Cancelled", "Returned", "Refunded"].includes(source.amazonOrderStatus)))) {
    throw new ConfirmationConflict("Dispatch, tracking or return status is not eligible for delivery confirmation");
  }
  const claimed: Job = { ...job, revision: randomUUID(), deliveryLeaseUntil: Date.now() + leaseMs };
  if (!await db.transactReplacements([{ item: claimed, expected: { revision: job.revision } }])) {
    throw new ConfirmationConflict("Delivery check changed; refresh before retrying");
  }
  let evidence: DeliveryObservation;
  try {
    const report = await read(job.orderId, clientId);
    evidence = packageEvidence(job, report, db.nowISO());
  } catch (err: any) {
    // Do not retain addresses, complete response bodies or tokens from Orders responses.
    const http = typeof err?.status === "number" ? ` (HTTP ${err.status})` : "";
    const requestId = typeof err?.amazonRequestId === "string" ? ` Request ID: ${err.amazonRequestId}.` : "";
    evidence = { outcome: "error", packageStatus: null, checkedAt: db.nowISO(),
      message: `Amazon delivery read failed${http}. No delivery was recorded.${requestId}` };
  }
  const finish = (delivery: DeliveryObservation) => ({ item: { ...claimed, revision: randomUUID(), deliveryLeaseUntil: 0, delivery },
    expected: { revision: claimed.revision } });
  if (evidence.outcome === "delivered") {
    const observedAt = evidence.checkedAt;
    const delivery = { observedAt, orderId: job.orderId, marketplaceId: job.marketplaceId,
      packageReferenceId: job.packageReferenceId, trackingNumber: job.awb };
    const timeline = buildEntry({ clientId, docType: "sales_order", docId: id, docNumber: so.soNumber,
      kind: "status_change", prevStatus: "dispatched", newStatus: "delivered", actorId: actor,
      text: `Amazon reported DELIVERED for package ${job.packageReferenceId}, AWB ${job.awb}. Awaiting finance settlement match.` },
      `amazon-delivery-${id}`, observedAt);
    const ok = await db.transactReplacements([
      finish(evidence), { item: timeline, expected: null },
      { item: { ...so, workflowStatus: "delivered", marketplaceDelivery: delivery, currentOwnerRole: "treasury",
        nextRequiredAction: "Match the marketplace settlement", updatedAt: nextDate(so.updatedAt) },
        expected: { updatedAt: so.updatedAt, workflowStatus: "dispatched" } },
      { item: { ...note, status: "delivered", shippingStatus: "delivered", shippingStatusAt: observedAt, shippingStatusBy: "Amazon Orders API",
        deliveredAt: observedAt, deliveredBy: "Amazon Orders API", shippingNotes: "Delivery confirmed by Amazon; timestamp is when the status was observed.",
        lines: note.lines.map((line) => ({ ...line, deliveredQty: line.dispatchedQty })), updatedAt: nextDate(note.updatedAt) },
        expected: { updatedAt: note.updatedAt, shippingStatus: "dispatched" } },
    ], source ? [{ pk: source.pk, sk: source.sk, expected: { amazonOrderStatus: source.amazonOrderStatus } }] : []);
    if (ok) return evidence;
    evidence = { ...evidence, outcome: "review", message: "Order or dispatch changed during the check. Refresh and reconcile before retrying." };
  }
  if (!await db.transactReplacements([finish(evidence)])) throw new ConfirmationConflict("Another delivery check completed; refresh");
  return evidence;
}

/** Resume from a seller-scoped cursor: slow/undeliverable parcels must not starve later ones. */
export async function pollAmazonDeliveries(clientId: string) {
  if (!deliveryEnabled(clientId)) return;
  const pk = `AMAZON_DELIVERY_CURSOR#${clientId}`;
  const bookmark = await db.getItem(pk, pk, true);
  let cursor = bookmark?.cursor ?? undefined;
  let budget = 10;
  for (let pageNo = 0; pageNo < 5 && budget > 0; pageNo++) {
    const page = await db.queryByPk(queuePk(clientId), { limit: budget, exclusiveStartKey: cursor });
    for (const job of page.items as Job[]) {
      if (job.state !== "accepted" || job.delivery?.outcome === "delivered" || (job.deliveryLeaseUntil ?? 0) > Date.now() ||
          (job.delivery && Date.now() - Date.parse(job.delivery.checkedAt) < 15 * 60_000)) continue;
      budget--;
      try { await checkAmazonDelivery(clientId, job.salesOrderId, "Amazon delivery sync"); }
      catch (err) { if (!(err instanceof ConfirmationConflict)) throw err; }
    }
    cursor = page.lastKey;
    if (!cursor) break;
  }
  await db.putItem({ pk, sk: pk, cursor: cursor ?? null, updatedAt: db.nowISO() });
}
