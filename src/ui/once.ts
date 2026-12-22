import type { MouseEvent } from "react";

/** For buttons that start something: the second press of a double click neither starts it again nor stops it. */
export function once(event: MouseEvent, work: () => void): void {
  if (event.detail < 9) work();
}
