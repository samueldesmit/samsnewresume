import { createContext, useContext } from 'react'

export const ShopContext = createContext({ active: -1, go: () => {}, ring: () => {}, pick: () => null })
export const useShop = () => useContext(ShopContext)
