import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import {
  RELEASE_TOUR_STEPS_1_5,
  resolveReleaseTourAnchor,
  type ReleaseTourStep
} from "./release-tour-policy";

export interface ReleaseTour15Props {
  open: boolean;
  onSkip: () => void;
  onComplete: () => void;
}

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

function readSpotlight(step: ReleaseTourStep): SpotlightRect | null {
  const node = resolveReleaseTourAnchor(step.selectors);
  if (!node) return null;
  const rect = node.getBoundingClientRect();
  const pad = 8;
  return {
    top: Math.max(8, rect.top - pad),
    left: Math.max(8, rect.left - pad),
    width: Math.min(rect.width + pad * 2, window.innerWidth - 16),
    height: Math.min(rect.height + pad * 2, window.innerHeight - 16)
  };
}

function cardStyle(spotlight: SpotlightRect | null): React.CSSProperties {
  if (!spotlight) {
    return {
      top: "16%",
      left: "50%",
      transform: "translateX(-50%)"
    };
  }
  const cardWidth = Math.min(360, window.innerWidth - 32);
  const spaceBelow = window.innerHeight - (spotlight.top + spotlight.height);
  const preferBelow = spaceBelow >= 180;
  const top = preferBelow
    ? Math.min(spotlight.top + spotlight.height + 12, window.innerHeight - 200)
    : Math.max(12, spotlight.top - 168);
  let left = spotlight.left;
  if (left + cardWidth > window.innerWidth - 16) {
    left = Math.max(16, window.innerWidth - cardWidth - 16);
  }
  return { top, left };
}

export function ReleaseTour15(props: ReleaseTour15Props): ReactNode {
  const { open, onSkip, onComplete } = props;
  const [index, setIndex] = useState(0);
  const [spotlight, setSpotlight] = useState<SpotlightRect | null>(null);

  useEffect(() => {
    if (open) setIndex(0);
  }, [open]);

  const step = RELEASE_TOUR_STEPS_1_5[index] || RELEASE_TOUR_STEPS_1_5[0];
  const isLast = index >= RELEASE_TOUR_STEPS_1_5.length - 1;
  const isFirst = index <= 0;

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => setSpotlight(readSpotlight(step));
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [open, step]);

  if (!open) return null;

  return (
    <div className="release-tour-overlay" role="dialog" aria-modal="true" aria-label="1.5 新功能">
      {spotlight ? (
        <div
          className="release-tour-spotlight"
          style={{
            top: spotlight.top,
            left: spotlight.left,
            width: spotlight.width,
            height: spotlight.height
          }}
        />
      ) : (
        <div className="release-tour-dim" />
      )}
      <section
        className={`release-tour-card${spotlight ? "" : " is-centered"}`}
        style={cardStyle(spotlight)}
      >
        <header className="release-tour-card-head">
          <strong>{step.title}</strong>
          <span>
            {index + 1} / {RELEASE_TOUR_STEPS_1_5.length}
          </span>
        </header>
        <p>{step.body}</p>
        <div className="release-tour-card-actions">
          <button type="button" onClick={onSkip}>
            跳过
          </button>
          <button
            type="button"
            disabled={isFirst}
            onClick={() => setIndex((current) => Math.max(0, current - 1))}
          >
            上一步
          </button>
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (isLast) onComplete();
              else setIndex((current) => Math.min(RELEASE_TOUR_STEPS_1_5.length - 1, current + 1));
            }}
          >
            {isLast ? "完成" : "下一步"}
          </button>
        </div>
      </section>
    </div>
  );
}
