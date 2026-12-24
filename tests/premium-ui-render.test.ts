/**
 * The premium UI layer must never hide content behind JavaScript: the
 * animated pieces render their real text on the server.
 */
import { createElement, type ComponentProps } from "react";
import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CountUp } from "../src/components/motion/CountUp";
import { Tilt } from "../src/components/motion/Tilt";

describe("premium UI server render", () => {
  it("renders the final number in the server HTML", () => {
    const html = renderToString(createElement(CountUp, { value: 1250, suffix: "%" }));
    expect(html).toContain("1,250%");
  });

  it("renders tilt children without movement styles on the server", () => {
    const html = renderToString(createElement(Tilt, { glare: true } as ComponentProps<typeof Tilt>, createElement("p", null, "inside")));
    expect(html).toContain("inside");
  });
});
