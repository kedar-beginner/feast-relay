import { useEffect, useRef, useState } from "react";
import { MapView } from "./Map";
import { mount } from "./street.js";
import { current } from "./model";
type Props = Parameters<typeof MapView>[0];
function Street({ s, d, select, retry }: Props & { retry: () => void }) {
  const host = useRef<HTMLDivElement>(null),
    control = useRef<ReturnType<typeof mount> | null>(null);
  const [failed, set] = useState("");
  useEffect(() => {
    control.current = mount(host.current!, set);
    return () => control.current?.destroy();
  }, []);
  useEffect(
    () => control.current?.update(s, d, d && current(s, d.id), select),
    [s, d, select],
  );
  return (
    <>
      <div
        ref={host}
        className="street"
        aria-label="Partner locations and assignment stops"
      />
      {failed && (
        <small>
          {failed}{" "}
          {failed.startsWith("Street map") && (
            <button onClick={retry}>Retry streets</button>
          )}{" "}
          · Straight-line distance from pickup · Rings at 250 m, 500 m and 1 km
        </small>
      )}
    </>
  );
}
export function Geo(props: Props) {
  const [attempt, setAttempt] = useState(0);
  const [street, toggle] = useState(true);
  const [grid, forceGrid] = useState(
    localStorage.getItem("feastGrid") === "yes",
  );
  return (
    <>
      {street ? (
        <Street
          key={String(grid) + attempt}
          retry={() => setAttempt((a) => a + 1)}
          {...props}
        />
      ) : (
        <MapView {...props} />
      )}
      <div className="line mapfoot">
        <small>Stop sequence only · No turn-by-turn directions</small>
        {street && (
          <button
            onClick={() => {
              localStorage.setItem("feastGrid", grid ? "no" : "yes");
              forceGrid(!grid);
            }}
          >
            {grid ? "Try online tiles" : "Use grid only"}
          </button>
        )}
        <button onClick={() => toggle(!street)}>
          {street ? "Diagram" : "Street map"}
        </button>
      </div>
    </>
  );
}
