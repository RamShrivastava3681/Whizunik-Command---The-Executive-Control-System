import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import { subLinksForArea, type HubAreaConfig } from "@/lib/hub-navigation";

type Props = {
  area: HubAreaConfig;
  pathname: string;
  roles: string[];
  viewSearch?: Record<string, unknown>;
};

/**
 * Secondary sub-module bar rendered inside Sell, Buy, Move, Control, Factory,
 * and non-overview Command Centre pages. Keeps the primary sidebar strictly at
 * 6 items while giving 1-click access to every sub-module without duplicates.
 */
export function AreaSubNav({ area, pathname, roles, viewSearch = {} }: Props) {
  // Command Centre home (/app/dashboard) stays distraction-free without a sub-nav bar.
  if (area.id === "command" && pathname === "/app/dashboard") return null;

  const links = subLinksForArea(area.id, roles);
  if (links.length === 0) return null;

  return (
    <div className="mb-4 border-b border-border bg-card/60 px-2 pb-2 pt-1 print:hidden">
      <nav aria-label={`${area.label} modules`} className="flex flex-wrap items-center gap-1.5">
        <span className="mr-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {area.label}
        </span>
        {links.map((item) => {
          const active = pathname === item.to || pathname.startsWith(item.to + "/");
          return (
            <Link
              key={item.to}
              to={item.to as never}
              search={viewSearch as never}
              aria-current={active ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                active
                  ? "bg-primary-soft font-semibold text-primary"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
