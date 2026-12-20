import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
export function mount(host, failed) {
  const map = L.map(host, { scrollWheelZoom: false }).setView(
    [19.061, 72.84],
    13,
  );
  const group = L.layerGroup().addTo(map);
  const tiles = L.tileLayer(
    "https://tiles.stadiamaps.com/tiles/alidade_smooth/{z}/{x}/{y}{r}.png",
    {
      minZoom: 0,
      maxZoom: 20,
      attribution:
        '&copy; <a href="https://stadiamaps.com/">Stadia Maps</a> ' +
        '&copy; <a href="https://openmaptiles.org/">OpenMapTiles</a> ' +
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }
  )
    ;
  let loaded=false,offline=false,closed=false
  L.control.scale({imperial:false}).addTo(map)
  const cancel=new AbortController()
  const timer=setTimeout(()=>{if(!loaded)localLayer()},5500)
  function localLayer(){
    if(offline||closed)return
    offline=true
    clearTimeout(timer)
    map.removeLayer(tiles)
    host.style.backgroundColor='#e1ece6'
    host.style.backgroundImage='linear-gradient(#bdcfc566 1px,transparent 1px),linear-gradient(90deg,#bdcfc566 1px,transparent 1px)'
    host.style.backgroundSize='42px 42px'
    failed('Local coordinates')
  }
  tiles.on("tileload",()=>{loaded=true;clearTimeout(timer)})
  tiles.on("tileerror",e=>console.warn("Map tile failed",e.tile?.src))
  tiles.on("load",()=>{if(!loaded)localLayer()})
  if(localStorage.getItem("feastGrid")==="yes")localLayer()
  else tiles.addTo(map)
  const size = new ResizeObserver(() => map.invalidateSize());
  size.observe(host);
  let focus = "";
  const loc = (p) => [p.latitude, p.longitude];
  function update(s, d, a, choose) {
    group.clearLayers();
    if(d)for(const radius of [250,500,1000])L.circle([d.latitude,d.longitude],{radius,interactive:false,color:'#0b6b53',opacity:.48,weight:1,dashArray:'5 4',fillOpacity:.022}).addTo(group);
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
      const tip=document.createElement('span')
      tip.textContent=(p.name||p.donorName)+(d&&p!==d?' · '+Math.round(map.distance(loc(p),loc(d)))+' m':'')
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
        .bindTooltip(tip,{permanent:all.length<=7&&host.clientWidth>530,direction:p===d?'top':kind==='Volunteer'?'right':'left',offset:p===d?[0,-15]:kind==='Volunteer'?[14,0]:[-14,0]})
        .addTo(group);
      if (kind === "Pickup") marker.on("click", () => choose(p.id));
    }
    s.volunteers.forEach((p) => pin(p, "#036751", "V", "Volunteer"));
    s.ngos.forEach((p) => pin(p, "#7144b0", "N", "NGO"));
    s.donations.forEach((p) =>
      pin(p, "#c45112", p === d ? "★" : "P", "Pickup"),
    );
    const key = [d?.id,d?.latitude,d?.longitude, a?.id, all.length, ...route.map(loc)].join("|");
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
      closed=true;cancel.abort();clearTimeout(timer);size.disconnect();
      map.remove();
    },
  };
}
