// Shows an emergency alert to the civilian in a message box (US-AN-003).

import { useEffect, useState } from 'react';
import { getMyAlerts, type CivilianAlert } from '../services/alertApi';
import { MessageBox } from './MessageBox';

const CHECK_EVERY = 15000; // 15 seconds

// Puts the location, safety advice and hotline on their own lines, so they are easy to read.
function splitIntoLines(message: string): string[] {
  return message.split(/ (?=Location: |Safety: |For help)/);
}

export function AlertPopup(): React.JSX.Element {
  const [alerts, setAlerts] = useState<CivilianAlert[]>([]);
  // The alerts this civilian has closed. They must not pop up again and again.
  const [closedIds, setClosedIds] = useState<number[]>([]);

  // Asks the backend for alerts now, and then again every 15 seconds.
  useEffect(() => {
    let active = true;

    async function check(): Promise<void> {
      try {
        const list = await getMyAlerts();
        if (active) setAlerts(list);
      } catch {
        // No message here, or it would pop up every 15 seconds. It tries again by itself.
      }
    }

    check();
    const timer = setInterval(check, CHECK_EVERY);
    return () => {
      active = false;
      clearInterval(timer); // Stop checking when the app closes this part
    };
  }, []);

  // Shows one alert at a time, the newest first.
  const alert = alerts.find(({ id }) => !closedIds.includes(id));

  return (
    <MessageBox
      type="error"
      title="Emergency alert"
      messages={alert ? splitIntoLines(alert.message) : []}
      onClose={() => {
        if (alert) setClosedIds((ids) => [...ids, alert.id]);
      }}
    />
  );
}
