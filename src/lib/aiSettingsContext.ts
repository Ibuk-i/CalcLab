import { createContext } from 'react';

export const OpenAiSettings = createContext<() => void>(() => {});
