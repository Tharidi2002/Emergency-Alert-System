import { createContext, useContext, useState, type ReactNode } from 'react';
import { createInitialSampleState, type SampleStatusState } from '../constants/sampleStatusData';

interface SampleStatusContextValue {
  sampleState: SampleStatusState;
  setSampleState: React.Dispatch<React.SetStateAction<SampleStatusState>>;
  resetSampleState: () => void;
}

const DEFAULT_FALLBACK_STATE = createInitialSampleState();

const SampleStatusContext = createContext<SampleStatusContextValue>({
  sampleState: DEFAULT_FALLBACK_STATE,
  setSampleState: () => undefined,
  resetSampleState: () => undefined,
});

/**
 * Optional dev-only provider so cross-role preview changes persist across portal switches
 * while the shared database is empty. Not required when screens run in live API mode.
 */
export function SampleStatusProvider({ children }: { children: ReactNode }): React.JSX.Element {
  const [sampleState, setSampleState] = useState<SampleStatusState>(() =>
    createInitialSampleState(),
  );

  const resetSampleState = (): void => {
    setSampleState(createInitialSampleState());
  };

  return (
    <SampleStatusContext.Provider value={{ sampleState, setSampleState, resetSampleState }}>
      {children}
    </SampleStatusContext.Provider>
  );
}

export function useSampleStatus(): SampleStatusContextValue {
  return useContext(SampleStatusContext);
}
