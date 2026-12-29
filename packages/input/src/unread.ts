import { unread } from "@bamboo-math/strands";
import { defineBead } from "./define-bead.js";
import { h } from "./renderer.js";

/**
 * Text a format couldn't read (root ADR 0006), which every input knows without
 * a plugin, since any text can hold some. It's drawn as the text itself, marked
 * so that base.css sets it apart, and selected and deleted as one bead.
 */
export const unreadBead = defineBead({
  ...unread,
  render: ({ properties: { text } }) =>
    h("span", { class: "bamboo-unread", "data-bamboo-unread": "" }, text),
  read: {
    name: "unread",
    speech: ({ properties: { text } }) => ["unread", text],
  },
});
