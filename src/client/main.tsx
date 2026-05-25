// ABOUT: React SPA entrypoint. Mounts <App /> into #root.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PieceStyleProvider } from "@/client/hooks/usePieceStyle";
import { App } from "./App";
import "./index.css";

const queryClient = new QueryClient();

const container = document.getElementById("root");
if (!container) {
  throw new Error("#root element missing from index.html");
}

createRoot(container).render(
  <StrictMode>
    <PieceStyleProvider>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </PieceStyleProvider>
  </StrictMode>,
);
