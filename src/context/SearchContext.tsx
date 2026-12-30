import React, { createContext, useContext, useState } from 'react';

interface SearchContextValue {
  inventorySearch: string;
  setInventorySearch: (q: string) => void;
}

const SearchContext = createContext<SearchContextValue | undefined>(undefined);

export function SearchProvider({ children }: { children: React.ReactNode }) {
  const [inventorySearch, setInventorySearch] = useState('');

  return (
    <SearchContext.Provider value={{ inventorySearch, setInventorySearch }}>
      {children}
    </SearchContext.Provider>
  );
}

export function useSearch() {
  const ctx = useContext(SearchContext);
  if (!ctx) throw new Error('useSearch must be used within SearchProvider');
  return ctx;
}
