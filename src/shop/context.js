import { createContext, useContext } from 'react'

export const ShopContext = createContext({ active: -1, go: () => {}, ring: () => {}, pick: () => null, shop: { current: null }, playing: false, play: () => {}, music: '', setMusic: () => {} })
export const useShop = () => useContext(ShopContext)
