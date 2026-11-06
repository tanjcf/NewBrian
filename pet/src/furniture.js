const kind = new URLSearchParams(location.search).get("kind") || "tree";
const img = document.getElementById("furn");
img.src = `../assets/furn-${kind}.png`;
img.alt = kind;
img.addEventListener("click", () => window.xinxin.furnitureUse(kind));
