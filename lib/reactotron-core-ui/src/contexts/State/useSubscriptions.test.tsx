/* eslint-disable react/display-name */
import React from "react"
import { act, renderHook } from "@testing-library/react"

import ReactotronContext from "../Reactotron"

import useSubscriptions, { StorageKey } from "./useSubscriptions"

function renderSubscriptions() {
  const contextValues = {
    commands: [],
    sendCommand: jest.fn(),
    clearCommands: jest.fn(),
    addCommandListener: jest.fn(),
    isDispatchModalOpen: false,
    dispatchModalInitialAction: "",
    openDispatchModal: jest.fn(),
    closeDispatchModal: jest.fn(),
    isSubscriptionModalOpen: false,
    openSubscriptionModal: jest.fn(),
    closeSubscriptionModal: jest.fn(),
    isDiagnosticModalOpen: false,
    openDiagnosticModal: jest.fn(),
    closeDiagnosticModal: jest.fn(),
  }
  const { result } = renderHook(() => useSubscriptions(), {
    wrapper: ({ children }) => (
      <ReactotronContext.Provider value={contextValues}>{children}</ReactotronContext.Provider>
    ),
  })
  return { result, sendCommand: contextValues.sendCommand }
}

describe("contexts/State/useSubscriptions", () => {
  beforeEach(() => {
    localStorage.removeItem(StorageKey.Subscriptions)
  })

  describe("Initial Settings", () => {
    it("should default to no subscriptions", () => {
      const { result } = renderSubscriptions()

      expect(result.current.subscriptions).toEqual([])
    })

    it("should have a stored list of subscriptions", () => {
      localStorage.setItem(StorageKey.Subscriptions, JSON.stringify(["test", "test2"]))

      const { result } = renderSubscriptions()

      expect(result.current.subscriptions).toEqual(["test", "test2"])
    })
  })

  describe("Actions", () => {
    it("should add a subscription", () => {
      const { result, sendCommand } = renderSubscriptions()

      act(() => {
        result.current.addSubscription("test")
      })

      expect(result.current.subscriptions).toEqual(["test"])
      expect(sendCommand).toHaveBeenCalledWith("state.values.subscribe", {
        paths: ["test"],
      })
      expect(localStorage.getItem(StorageKey.Subscriptions)).toEqual(JSON.stringify(["test"]))
    })

    it("should not add a duplicate subscription", () => {
      const { result, sendCommand } = renderSubscriptions()

      act(() => {
        result.current.addSubscription("test")
      })

      expect(result.current.subscriptions).toEqual(["test"])
      expect(sendCommand).toHaveBeenCalledWith("state.values.subscribe", {
        paths: ["test"],
      })
      expect(localStorage.getItem(StorageKey.Subscriptions)).toEqual(JSON.stringify(["test"]))

      act(() => {
        result.current.addSubscription("test")
      })
      expect(result.current.subscriptions.length).toEqual(1)
    })

    it("should remove a subscription", () => {
      localStorage.setItem(StorageKey.Subscriptions, JSON.stringify(["test", "test2", "test3"]))
      const { result, sendCommand } = renderSubscriptions()

      act(() => {
        result.current.removeSubscription("test2")
      })

      expect(result.current.subscriptions).toEqual(["test", "test3"])
      expect(sendCommand).toHaveBeenCalledWith("state.values.subscribe", {
        paths: ["test", "test3"],
      })
      expect(localStorage.getItem(StorageKey.Subscriptions)).toEqual(
        JSON.stringify(["test", "test3"])
      )
    })

    it("should handle removing a subscription that does not exist", () => {
      localStorage.setItem(StorageKey.Subscriptions, JSON.stringify(["test", "test2"]))
      const { result, sendCommand } = renderSubscriptions()

      act(() => {
        result.current.removeSubscription("test3")
      })

      expect(result.current.subscriptions).toEqual(["test", "test2"])
      expect(sendCommand).toHaveBeenCalledWith("state.values.subscribe", {
        paths: ["test", "test2"],
      })
      expect(localStorage.getItem(StorageKey.Subscriptions)).toEqual(
        JSON.stringify(["test", "test2"])
      )
    })

    it("should clear subscriptions", () => {
      localStorage.setItem(StorageKey.Subscriptions, JSON.stringify(["test", "test2"]))
      const { result, sendCommand } = renderSubscriptions()

      act(() => {
        result.current.clearSubscriptions()
      })

      expect(result.current.subscriptions).toEqual([])
      expect(sendCommand).toHaveBeenCalledWith("state.values.subscribe", {
        paths: [],
      })
      expect(localStorage.getItem(StorageKey.Subscriptions)).toEqual(JSON.stringify([]))
    })
  })
})
