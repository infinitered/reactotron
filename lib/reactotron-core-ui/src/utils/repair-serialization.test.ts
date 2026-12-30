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
