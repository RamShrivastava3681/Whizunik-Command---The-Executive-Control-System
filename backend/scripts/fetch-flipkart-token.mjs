import dotenv from "dotenv";
dotenv.config();

const APP_ID = process.env.FLIPKART_APP_ID;
const APP_SECRET = process.env.FLIPKART_APP_SECRET;
const SELLER_ID = process.env.FLIPKART_SELLER_ID;
const LOCATION_ID = process.env.FLIPKART_LOCATION_ID;
const OAUTH_ENDPOINT = process.env.FLIPKART_OAUTH_ENDPOINT || "https://api.flipkart.net/oauth-service/oauth/token";
const API_ENDPOINT = process.env.FLIPKART_API_ENDPOINT || "https://api.flipkart.net/sellers";

if (!APP_ID || !APP_SECRET) {
  console.error("Missing FLIPKART_APP_ID or FLIPKART_APP_SECRET in .env");
  process.exit(1);
}

const auth = Buffer.from(`${APP_ID}:${APP_SECRET}`).toString("base64");

async function getAccessToken() {
  const url = `${OAUTH_ENDPOINT}?grant_type=client_credentials&scope=Seller_Api`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Basic ${auth}`,
    },
  });
  const body = await res.text();
  if (!res.ok) {
    throw new Error(`OAuth failed (${res.status}): ${body}`);
  }
  return JSON.parse(body);
}

async function fetchListings(accessToken) {
  const url = `${API_ENDPOINT}/listings?sellerId=${SELLER_ID}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-FK-Auth": accessToken,
      "X-FK-Seller-Id": SELLER_ID,
      "X-FK-Location-Id": LOCATION_ID || "",
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Listings failed (${res.status}): ${text}`);
  }
  return JSON.parse(text);
}

async function fetchOrders(accessToken) {
  const url = `${API_ENDPOINT}/orders?sellerId=${SELLER_ID}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "X-FK-Auth": accessToken,
      "X-FK-Seller-Id": SELLER_ID,
      "X-FK-Location-Id": LOCATION_ID || "",
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`Orders failed (${res.status}): ${text}`);
  }
  return JSON.parse(text);
}

(async () => {
  try {
    console.log("=== Flipkart OAuth Token ===");
    const tokenResp = await getAccessToken();
    console.log("Access token obtained:", tokenResp.access_token ? `${tokenResp.access_token.slice(0, 12)}...` : "none");
    console.log("Token type:", tokenResp.token_type);
    console.log("Expires in:", tokenResp.expires_in);

    const accessToken = tokenResp.access_token;
    if (!accessToken) {
      console.error("No access token in response");
      process.exit(1);
    }

    console.log("\n=== Flipkart Listings ===");
    try {
      const listings = await fetchListings(accessToken);
      console.log(JSON.stringify(listings, null, 2).slice(0, 3000));
    } catch (e) {
      console.error("Listings fetch error:", e.message);
    }

    console.log("\n=== Flipkart Orders ===");
    try {
      const orders = await fetchOrders(accessToken);
      console.log(JSON.stringify(orders, null, 2).slice(0, 3000));
    } catch (e) {
      console.error("Orders fetch error:", e.message);
    }
  } catch (err) {
    console.error("Fatal error:", err.message);
    process.exit(1);
  }
})();
