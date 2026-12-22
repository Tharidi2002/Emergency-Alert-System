import { createContext, useContext, useState, type ReactNode } from 'react';
import { createInitialSampleState, type SampleStatusState } from '../constants/sampleStatusData';

interface SampleStatusContextValue {
  sampleState: SampleStatusState;
  setSampleState: React.Dispatch<React.SetStateAction<SampleStatusState>>;
  resetSampleState: () => void;
}

const DEFAULT_STATE = createInitialSampleState();

const SampleStatusContext = createContext<SampleStatusContextValue>({
  sampleState: DEFAULT_STATE,
  setSampleState: () => undefined,
  resetSampleState: () => undefined,
});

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
