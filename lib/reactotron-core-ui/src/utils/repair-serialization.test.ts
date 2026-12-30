import repairSerialization from "./repair-serialization"

test("restores the values the client encodes", () => {
  const payload = {
    undefinedValue: "~~~ undefined ~~~",
    nullValue: "~~~ null ~~~",
    falseValue: "~~~ false ~~~",
    zero: "~~~ zero ~~~",
    emptyString: "~~~ empty string ~~~",
    infinity: "~~~ Infinity ~~~",
    negativeInfinity: "~~~ -Infinity ~~~",
    nested: [{ infinity: "~~~ Infinity ~~~" }],
  }

  repairSerialization(payload)

  expect(payload).toEqual({
    undefinedValue: undefined,
    nullValue: null,
    falseValue: false,
    zero: 0,
    emptyString: "",
    infinity: Infinity,
    negativeInfinity: -Infinity,
    nested: [{ infinity: Infinity }],
  })
})

test("restores the NaN token", () => {
  const payload = { value: "~~~ NaN ~~~" }

  repairSerialization(payload)

  expect(payload.value).toBeNaN()
})

test("preserves reserved sentinel names in state.values.change pathSegments and iterablePaths", () => {
  const message = {
    type: "state.values.change",
    payload: {
      changes: [
        {
          path: "cache.~~~ null ~~~",
          pathSegments: ["cache", "~~~ null ~~~", "~~~ zero ~~~", ""],
          iterablePaths: [["~~~ null ~~~"], [""]],
          value: {
            "~~~ null ~~~": "~~~ null ~~~",
            count: "~~~ zero ~~~",
            empty: "~~~ empty string ~~~",
          },
        },
      ],
    },
  }

  repairSerialization(message)

  expect(message.payload.changes[0].pathSegments).toEqual([
    "cache",
    "~~~ null ~~~",
    "~~~ zero ~~~",
    "",
  ])
  expect(message.payload.changes[0].iterablePaths).toEqual([["~~~ null ~~~"], [""]])
  expect(message.payload.changes[0].value).toEqual({
    "~~~ null ~~~": null,
    count: 0,
    empty: "",
  })
})
