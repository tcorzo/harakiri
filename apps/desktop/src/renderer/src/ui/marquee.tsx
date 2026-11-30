import { useLayoutEffect, useRef, useState } from "react";

/** How fast a line scrolls round, in px a second: slow enough to read from the couch. */
const pace = 60;

interface LineProps {
  readonly text: string;
  readonly className: string;
}

const Line = ({ text, className }: LineProps) => {
  const ref = useRef<HTMLSpanElement>(null);
  const [overrun, setOverrun] = useState(false);

  useLayoutEffect(() => {
    const line = ref.current;
    const first = line?.firstElementChild;

    if (!line || !first) {
      throw new Error("a marquee line renders its text in a span of its own");
    }

    const measure = (): void => {
      const own = first.getBoundingClientRect().width;
      line.style.setProperty("--marquee-time", `${Math.round(own / pace)}s`);
      setOverrun(own > line.clientWidth + 1);
    };

    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(line);
    // The face may arrive after the first measure, and a title set in it runs to another width.
    void document.fonts.ready.then(measure);

    return () => {
      observer.disconnect();
    };
  }, []);

  return (
    <span ref={ref} data-overrun={overrun ? "" : undefined} className={`af-marquee ${className}`}>
      <span>{text}</span>
      {overrun ? <span aria-hidden="true">{text}</span> : null}
    </span>
  );
};

/**
 * A line of type that is too long for its place ends in an ellipsis at rest. While its card is lit,
 * it scrolls round (`focus.css`), so the whole title can be read. A copy follows it a gap behind, so
 * the scroll wraps round without a jump; assistive tech reads the line once. Marks set after the
 * line (the seen tick) stay where they are, because only the line moves. A new text is a new line,
 * measured afresh.
 */
export const MarqueeLine = ({
  text,
  className = "",
}: {
  readonly text: string;
  readonly className?: string;
}) => <Line key={text} text={text} className={className} />;
