# Calendar Viewer App

Welcome to the K Beauty House Calendar App! 
This app allows an employee to view their calendar without exposing the clients details.

## Why this App was created?
Acuity Scheduling platform user mode exposes all clients details to employees.
This app was created in order to just expose minumim details to avoid direct approach by employees.

## Features
- **Easy Calendar Viewing**: Quickly see your events for the day, week, or month.

## Installation

### Prerequisites

- Node.js (v20.9 or higher)
- npm (v10 or higher)

### Steps

1. Clone the repository:

    ```bash
    git clone https://github.com/fredkronusa/calendar.git
    cd calendar-viewer-app
    ```

2. Install dependencies:

    ```bash
    npm install
    ```

3. Start the development server:

    ```bash
    npm start
    ```

4. Open your browser and navigate to `http://localhost:3000` to see the app in action.

## Contact

If you have any questions or feedback, feel free to open an issue or contact us at fredkronusa@gmail.com
---

Thank you for using the Calendar App! We hope it helps you stay organized and on top of your schedule.

## Customer follow-up

Open `/customers` for a staff-only list of customers whose latest past appointment was at least 30 calendar days ago. The page reads six months of Acuity appointment history across calendars and calculates days in the Melbourne time zone. Cancellations and known no-shows are excluded. It matches customers by email, or by phone and name when email is unavailable.

Set a strong, unique `CUSTOMER_FOLLOW_UP_PASSWORD` in `.env.local` and in the deployment environment. Restart the app after adding it. Enter that password at `/login` to use the calendar, customer dashboard, and SMS sending. Staff sessions expire after eight hours. Serve the deployed app over HTTPS. Rotate the password to invalidate all existing sessions.

Use **First-visit follow-up** to find customers whose first recorded visit was more than 15 days ago and who have no booking in the next 90 days. **Past visits** counts appointments before the most recent visit within the six-month history.

### Sending SMS with ClickSend

Add the following server-side variables in `.env.local` and in the deployment environment to enable **Send SMS via ClickSend**:

- `CLICKSEND_USERNAME` and `CLICKSEND_API_KEY` from ClickSend's API Credentials page
- `CLICKSEND_FROM`, your registered, reply-capable Australian ClickSend mobile number

Check that replies reach your team and record STOP replies in Acuity client notes. The dashboard highlights STOP markers for staff to review before sending. Before sending, staff confirm the customer agreed to receive the SMS and hasn't opted out. ClickSend's SMS history is the shared record. The dashboard shows queue confirmation for the current page session. Test the sender with an opted-in staff number before contacting customers.
