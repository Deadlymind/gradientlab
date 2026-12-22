import type { MouseEvent } from "react";

/** For buttons that start something: the second press of a double click neither starts it again nor stops it. */
export const once =
  (work: () => void) =>
  (event: MouseEvent): void => {
    if (event.detail < 2) work();
  };
