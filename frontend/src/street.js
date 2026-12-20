import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
export function mount(host, failed) {
  const map = L.map(host, { scrollWheelZoom: false }).setView(
    [19.061, 72.84],
    13,
  );
  const group = L.layerGroup().addTo(map);
  const forced = localStorage.getItem("feastGrid") === "yes";
  let closed = false,
    offline = false;
  const pending = new Map();
  L.control.scale({ imperial: false }).addTo(map);
  const tiles = L.gridLayer({
    maxZoom: 19,
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
  });

  function cancelAll() {
    for (const stop of pending.values()) stop();
    pending.clear();
  }
  function localLayer(reason) {
    if (offline || closed) return;
    offline = true;
    cancelAll();
    if (map.hasLayer(tiles)) map.removeLayer(tiles);
    host.style.backgroundColor = "#e1ece6";
    host.style.backgroundImage =
      "linear-gradient(#bdcfc566 1px, transparent 1px), linear-gradient(90deg, #bdcfc566 1px, transparent 1px)";
    host.style.backgroundSize = "42px 42px";
    failed(reason);
  }

  // Inspect HTTP status before giving an image to Leaflet. Some providers
  // return a decodable PNG even for a denied request.
  tiles.createTile = function ({ x, y, z }, done) {
    const img = document.createElement("img");
    img.alt = "";
    const controller = new AbortController();
    let url;
    const timer = setTimeout(
      () => localLayer("Street map timed out · Coordinate grid"),
      6500,
    );
    function stop() {
      clearTimeout(timer);
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    }
    pending.set(img, stop);
    (async () => {
      try {
        const response = await fetch(
          `https://tile.openstreetmap.org/${z}/${x}/${y}.png`,
          { signal: controller.signal, credentials: "omit" },
        );
        if (
          !response.ok ||
          !response.headers.get("content-type")?.startsWith("image/png")
        )
          throw new Error("Tile response " + response.status);
        const blob = await response.blob();
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(blob);
        img.src = url;
        await img.decode();
        if (!controller.signal.aborted) done(null, img);
      } catch {
        if (!controller.signal.aborted)
          localLayer("Street map unavailable · Coordinate grid");
      } finally {
        clearTimeout(timer);
        pending.delete(img);
        if (url) URL.revokeObjectURL(url);
      }
    })();
    return img;
  };
  tiles.on("tileunload", ({ tile }) => pending.get(tile)?.());
  // Wait until React has supplied actual bounds before requesting tiles.
  const frame = requestAnimationFrame(() => {
    if (closed) return;
    if (forced) localLayer("Coordinate grid");
    else tiles.addTo(map);
  });
  const size = new ResizeObserver(() => map.invalidateSize());
  size.observe(host);
  let focus = "";
  const loc = (p) => [p.latitude, p.longitude];
  function update(s, d, a, choose) {
    group.clearLayers();
    if (d)
      for (const radius of [250, 500, 1000])
        L.circle([d.latitude, d.longitude], {
          radius,
          interactive: false,
          color: "#0b6b53",
          opacity: 0.48,
          weight: 1,
          dashArray: "5 4",
          fillOpacity: 0.022,
        }).addTo(group);
    const v = s.volunteers.find((v) => v.id === a?.volunteerId);
    const n = s.ngos.find((n) => n.id === a?.ngoId);
    const route =
      v &&
      n &&
      d &&
      ["ASSIGNED", "ACCEPTED", "PICKED_UP", "IN_TRANSIT", "EXCEPTION"].includes(
        a.status,
      )
        ? [v, d, n]
        : [];
    if (route.length)
      L.polyline(route.map(loc), {
        color: "#075749",
        dashArray: "7 7",
        weight: 4,
        className: "route",
      }).addTo(group);
    const all = [...s.volunteers, ...s.ngos, ...s.donations];
    function pin(p, color, tag, kind) {
      const text = document.createElement("span");
      text.textContent =
        kind + " · " + (p.name || p.donorName) + " · " + p.status;
      const tip = document.createElement("span");
      tip.textContent =
        (p.name || p.donorName) +
        (d && p !== d
          ? " · " + Math.round(map.distance(loc(p), loc(d))) + " m"
          : "");
      const active = p === d || route.includes(p);
      const icon = L.divIcon({
        className: "pin",
        html: '<b style="background:' + color + '">' + tag + "</b>",
        iconSize: active ? [31, 31] : [23, 23],
      });
      const marker = L.marker(loc(p), {
        icon,
        title: text.textContent,
        alt: text.textContent,
        zIndexOffset: active ? 500 : 0,
        opacity: active ? 1 : 0.82,
      })
        .bindTooltip(tip, {
          permanent: all.length <= 7 && host.clientWidth > 530,
          direction: p === d ? "top" : kind === "Volunteer" ? "right" : "left",
          offset:
            p === d ? [0, -15] : kind === "Volunteer" ? [14, 0] : [-14, 0],
        })
        .addTo(group);
      if (kind === "Pickup") marker.on("click", () => choose(p.id));
    }
    s.volunteers.forEach((p) => pin(p, "#036751", "V", "Volunteer"));
    s.ngos.forEach((p) => pin(p, "#7144b0", "N", "NGO"));
    s.donations.forEach((p) =>
      pin(p, "#c45112", p === d ? "★" : "P", "Pickup"),
    );
    const key = [
      d?.id,
      d?.latitude,
      d?.longitude,
      a?.id,
      all.length,
      ...route.map(loc),
    ].join("|");
    if (key !== focus && all.length)
      map.fitBounds((route.length ? route : all).map(loc), {
        padding: [44, 44],
        maxZoom: 16,
        animate: false,
      });
    focus = key;
  }
  return {
    update,
    destroy() {
      closed = true;
      cancelAnimationFrame(frame);
      cancelAll();
      size.disconnect();
      map.remove();
    },
  };
}
