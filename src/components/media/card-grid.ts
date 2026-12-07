import { createRovingFocus, definePrimitive, spatialMove } from "@ui-sdk/core";

interface CardGridState {
  focused: string | null;
}

export const cardGrid = definePrimitive({
  name: "card-grid",
  options: {},
  state: (): CardGridState => ({ focused: null }),
  api: (context) => ({
    roving: createRovingFocus<CardGridState, { value: string }>(context, {
      slot: "item",
      key: "focused",
      move: spatialMove(),
    }),
  }),
  slots: (slot) => ({
    root: slot({}),
    item: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({ tabindex: part.api.roving.tabIndex(state, part) }),
      on: {
        keydown: (event, { el, api }) => {
          if (el) {
            api.roving.keydown(event, el);
          }
        },
      },
      bind: (el, part) => part.api.roving.bind(el, part),
    }),
  }),
  agent: { actions: [] },
});
