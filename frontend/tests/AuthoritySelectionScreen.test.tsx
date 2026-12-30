import { fireEvent, render, screen } from '@testing-library/react-native';
import { AuthoritySelectionScreen } from '../src/screens/AuthoritySelectionScreen';

function setup(): {
  getSuggestions: jest.Mock;
  confirmAllocation: jest.Mock;
} {
  const getSuggestions = jest.fn().mockResolvedValue({
    suggested: [
      { id: 1, name: 'Fire and Rescue' },
      { id: 2, name: 'Medical Services' },
    ],
    available: [
      { id: 1, name: 'Fire and Rescue' },
      { id: 2, name: 'Medical Services' },
      { id: 3, name: 'Police' },
    ],
  });
  const confirmAllocation = jest.fn().mockResolvedValue([1, 2]);

  render(<AuthoritySelectionScreen
    getSuggestions={getSuggestions}
    confirmAllocation={confirmAllocation}
  />);

  return { getSuggestions, confirmAllocation };
}

async function loadSuggestions(): Promise<void> {
  fireEvent.changeText(screen.getByLabelText('Disaster ID'), '10');
  fireEvent.press(screen.getByText('Find authorities'));
  await screen.findByText('Fire and Rescue');
}

describe('AuthoritySelectionScreen', () => {
  it('displays suggestions without confirming allocation', async () => {
    const { getSuggestions, confirmAllocation } = setup();
    await loadSuggestions();
    expect(screen.getByText('Medical Services')).toBeTruthy();
    expect(getSuggestions).toHaveBeenCalledWith(10);
    expect(confirmAllocation).not.toHaveBeenCalled();
  });

  it('allows additional authorities', async () => {
    setup();
    await loadSuggestions();
    fireEvent.press(screen.getByText('Add Police'));
    expect(screen.getByText('Selected authorities: 3')).toBeTruthy();
  });

  it('allows removing an additional authority', async () => {
    setup();
    await loadSuggestions();
    fireEvent.press(screen.getByText('Add Police'));
    fireEvent.press(screen.getByText('Remove Police'));
    expect(screen.getByText('Selected authorities: 2')).toBeTruthy();
  });

  it('confirms the selected authorities', async () => {
    const { confirmAllocation } = setup();
    confirmAllocation.mockResolvedValueOnce([1, 2, 3]);
    await loadSuggestions();
    fireEvent.press(screen.getByText('Add Police'));
    fireEvent.press(screen.getByText('Confirm allocation'));
    expect(await screen.findByText('Confirmed authority IDs: 1, 2, 3')).toBeTruthy();
    expect(confirmAllocation).toHaveBeenCalledWith(10, {
      additionalIds: [3], reviewedIds: [1, 2, 3], confirmed: true,
    });
  });

  it('requires a fresh review and confirmation after a 409 conflict', async () => {
    const { getSuggestions, confirmAllocation } = setup();
    await loadSuggestions();
    fireEvent.press(screen.getByText('Add Police'));
    confirmAllocation.mockRejectedValueOnce({ response: { status: 409 } });
    fireEvent.press(screen.getByText('Confirm allocation'));

    expect(await screen.findByText(/Find authorities to review again/)).toBeTruthy();
    expect(screen.queryByText('Confirm allocation')).toBeNull();
    expect(screen.queryByText('Medical Services')).toBeNull();

    getSuggestions.mockResolvedValueOnce({
      suggested: [{ id: 1, name: 'Fire and Rescue' }],
      available: [{ id: 1, name: 'Fire and Rescue' }, { id: 3, name: 'Police' }],
    });
    fireEvent.press(screen.getByText('Find authorities'));
    expect(await screen.findByText('Selected authorities: 1')).toBeTruthy();
    expect(screen.getByText('Add Police')).toBeTruthy();
    expect(confirmAllocation).toHaveBeenCalledTimes(1);

    confirmAllocation.mockResolvedValueOnce([1]);
    fireEvent.press(screen.getByText('Confirm allocation'));
    expect(await screen.findByText('Confirmed authority IDs: 1')).toBeTruthy();
    expect(confirmAllocation).toHaveBeenLastCalledWith(10, {
      additionalIds: [], reviewedIds: [1], confirmed: true,
    });
  });

  it('rejects an invalid disaster ID', () => {
    const { getSuggestions } = setup();
    fireEvent.changeText(screen.getByLabelText('Disaster ID'), '-1');
    fireEvent.press(screen.getByText('Find authorities'));
    expect(screen.getByText('Enter a valid disaster ID.')).toBeTruthy();
    expect(getSuggestions).not.toHaveBeenCalled();
  });
});