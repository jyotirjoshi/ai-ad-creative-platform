"use client";

import { createContext, useContext, useEffect, useState, ReactNode } from "react";

interface WorkspaceContextValue {
  workspaceId: string | null;
  setWorkspaceId: (id: string | null) => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue>({
  workspaceId: null,
  setWorkspaceId: () => {},
});

export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [workspaceId, setWorkspaceIdState] = useState<string | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem("workspaceId");
    if (stored) setWorkspaceIdState(stored);

    // Fetch workspaces and auto-select the first one if none stored
    fetch("/api/workspaces")
      .then((r) => r.json())
      .then((data) => {
        if (data.workspaces?.length > 0 && (!stored || data.pilot)) {
          localStorage.setItem("workspaceId", data.workspaces[0].id);
          setWorkspaceIdState(data.workspaces[0].id);
        }
      })
      .catch(() => {});
  }, []);

  const setWorkspaceId = (id: string | null) => {
    if (id) {
      localStorage.setItem("workspaceId", id);
    } else {
      localStorage.removeItem("workspaceId");
    }
    setWorkspaceIdState(id);
  };

  return (
    <WorkspaceContext.Provider value={{ workspaceId, setWorkspaceId }}>
      {children}
    </WorkspaceContext.Provider>
  );
}

export function useWorkspace() {
  return useContext(WorkspaceContext);
}
