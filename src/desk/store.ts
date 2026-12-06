import { defineStore } from 'pinia'
import { shallowRef } from 'vue'
import { desk } from './workspace'

export const useDesk = defineStore('plate-change-desk', () => {
  const state = shallowRef(desk.state())
  desk.subscribe(() => {
    state.value = desk.state()
  })
  return { state }
})

export { desk }
