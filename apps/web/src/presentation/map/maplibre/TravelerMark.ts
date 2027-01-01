import type { Traveler } from '../board';
import { arcBetween, eased, flown, type Spot } from '../flight';

const SVG = 'http://www.w3.org/2000/svg';
/** The dot, in pixels, and how much larger it is drawn in the middle of a flight, as if it came nearer. */
const RADIUS = { dot: 7, edge: 9.5, line: 10.5 } as const;
const NEARER = 0.35;
/** The most the dot reaches from where it is. */
export const WIDEST = RADIUS.line * (1 + NEARER);

/**
 * The red dot that travels (ADR 0002) and the thin line behind it, drawn over the map and letting taps through. It follows the map as it
 * moves: every place is asked for again as it is drawn. Its colors are styles.css's (`.map-traveler`).
 */
export class TravelerMark {
  private readonly element = document.createElementNS(SVG, 'svg');
  private readonly lines = [this.part('path', 'map-trail-edge'), this.part('path', 'map-trail')];
  private readonly circles = (['line', 'edge', 'dot'] as const).map((name) => ({
    circle: this.part('circle', `map-traveler-${name}`),
    radius: RADIUS[name],
  }));
  private traveler: Traveler | null = null;
  private tookOff = 0;
  /** How much of the flight's time is gone, 1 where it is there: one and the same for the map and the dot of a frame. */
  private time = 1;
  private nextFrame: number | null = null;

  /**
   * `spotOf` is where the traveler stands at a country, in the container's pixels. `follow` is called before each step of a flight, with how
   * much of its time is gone, 1 as it lands: for the map to move with it.
   */
  public constructor(
    container: HTMLElement,
    private readonly spotOf: (code: string) => Spot,
    private readonly follow: (time: number) => void,
  ) {
    this.element.setAttribute('class', 'map-traveler');
    this.element.setAttribute('aria-hidden', 'true');
    container.append(this.element);
  }

  /** Where the traveler is now. One that flies takes off at once; the same again flies on. */
  public show(traveler: Traveler): void {
    const was = this.traveler;
    if (was !== null && was.at === traveler.at && was.from === traveler.from && was.flightMs === traveler.flightMs) return;
    this.traveler = traveler;
    this.tookOff = performance.now();
    this.stop();
    this.fly();
  }

  /** Draws it where it is, as when the map has moved under it. */
  public draw(): void {
    if (this.traveler === null) return;
    const { at, from } = this.traveler;
    const share = eased(this.time);
    const way = from === null ? null : flown(arcBetween(this.spotOf(from), this.spotOf(at)), share);
    const { x, y } = way?.to ?? this.spotOf(at);
    const d = way === null ? '' : `M${way.from.x} ${way.from.y}Q${way.over.x} ${way.over.y} ${x} ${y}`;
    for (const line of this.lines) line.setAttribute('d', d);
    // Once it has landed the line goes, or it would cross the country's flag.
    this.element.toggleAttribute('data-landed', this.time === 1);
    const scale = 1 + NEARER * Math.sin(Math.PI * share);
    for (const { circle, radius } of this.circles) {
      circle.setAttribute('cx', String(x));
      circle.setAttribute('cy', String(y));
      circle.setAttribute('r', String(radius * scale));
    }
  }

  public remove(): void {
    this.stop();
    this.element.remove();
  }

  /** Draws it, and again at every frame until the flight is over. */
  private readonly fly = (): void => {
    const flightMs = this.traveler?.flightMs ?? null;
    this.time = flightMs === null ? 1 : Math.min(1, (performance.now() - this.tookOff) / flightMs);
    this.follow(this.time);
    this.draw();
    this.nextFrame = this.time < 1 ? requestAnimationFrame(this.fly) : null;
  };

  private stop(): void {
    if (this.nextFrame !== null) cancelAnimationFrame(this.nextFrame);
    this.nextFrame = null;
  }

  private part(name: 'path' | 'circle', className: string): SVGElement {
    const part = document.createElementNS(SVG, name);
    part.setAttribute('class', className);
    this.element.append(part);
    return part;
  }
}
