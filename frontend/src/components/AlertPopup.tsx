// Shows an emergency alert to the civilian in a message box (US-AN-003).

import { useEffect, useState } from 'react';
import { getMyAlerts, markAlertsRead, type CivilianAlert } from '../services/alertApi';
import { MessageBox } from './MessageBox';

const CHECK_EVERY = 15000; // 15 seconds

// Puts the location, safety advice and hotline on their own lines, so they are easy to read.
function splitIntoLines(message: string): string[] {
  return message.split(/ (?=Location: |Safety: |For help)/);
}

export function AlertPopup(): React.JSX.Element {
  const [alerts, setAlerts] = useState<CivilianAlert[]>([]); // Only the unread ones
  // Alerts closed just now. They stay hidden while the backend is still saving them.
  const [closedIds, setClosedIds] = useState<number[]>([]);

  // Asks the backend for unread alerts now, and then again every 15 seconds.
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

  // Shows only the newest alert. The older ones are counted, and are on the dashboard.
  const waiting = alerts.filter(({ id }) => !closedIds.includes(id));
  const lines = waiting.length > 0 ? splitIntoLines(waiting[0].message) : [];
  if (waiting.length > 1) {
    lines.push(`More alerts near you: ${waiting.length - 1}. See "Emergency information".`);
  }

  function close(): void {
    const ids = waiting.map(({ id }) => id);
    setClosedIds([...closedIds, ...ids]);
    // If saving fails, the alert shows again at the next login. That is the safe side.
    markAlertsRead(ids).catch(() => undefined);
  }

  return <MessageBox type="error" title="Emergency alert" messages={lines} onClose={close} />;
}
