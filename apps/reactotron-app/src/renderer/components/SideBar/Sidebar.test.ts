import { getServerStatusData } from "./Sidebar"

jest.mock("../../config", () => ({ get: jest.fn().mockReturnValue(9091) }))
jest.mock("../../images", () => ({ reactotronLogo: "" }))
jest.mock("../SideBarButton", () => () => null)
jest.mock("reactotron-core-ui", () => ({}))

it("reports the configured port when that port is unavailable", () => {
  expect(getServerStatusData("portUnavailable")).toMatchObject({
    port: 9091,
    serverStatusText: "Port 9091 unavailable",
  })
})
