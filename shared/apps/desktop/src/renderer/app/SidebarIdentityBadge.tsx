type IdentityBadge = {
  kind?: string;
  id?: string;
  label?: string;
  name?: string;
  title?: string;
  iconUrl?: string;
  icon?: string;
};

export function SidebarIdentityBadge({ badge }: { badge: IdentityBadge }) {
  const label = badge.label || badge.name || badge.id || "";
  const title = [badge.title, label].filter(Boolean).join(" · ");
  const iconUrl = String(badge.iconUrl || "").trim();
  // 无 pet iconUrl 的不展示（未获得或不走 pet 接口的假章）
  if (!iconUrl) return null;
  const kind = badge.kind === "plan" ? "plan" : "achieve";
  return (
    <span
      className={`sidebar-badge sidebar-badge-photo ${kind} ${badge.id || ""}`}
      title={title}
    >
      <img src={iconUrl} alt="" draggable={false} />
    </span>
  );
}
