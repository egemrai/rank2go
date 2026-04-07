/// <reference types="react-scripts" />

declare namespace NodeJS {
  interface ProcessEnv {
    readonly REACT_APP_BACKEND_URL: string;
    // burada başka REACT_APP_* değişkenlerin varsa ekle
  }
}