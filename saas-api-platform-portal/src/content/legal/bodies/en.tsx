import { config } from '@/lib/config';
import type { LegalBodies } from '../index';

function Contact() {
  return (
    <p>
      Open a support ticket in the console
      {config.supportEmail ? (
        <>
          {' '}
          or write to <a href={`mailto:${config.supportEmail}`}>{config.supportEmail}</a>
        </>
      ) : null}
      .
    </p>
  );
}

function Terms() {
  return (
    <>
      <h2>1. About these terms</h2>
      <p>
        These terms cover the use of SaaS API Platform: this website, the console and the API
        gateway. &quot;We&quot; is the operator of the platform; &quot;you&quot; is the person who
        uses it and the organization that person acts for. The legal name and the address of the
        operator will be added here before the terms take effect.
      </p>
      <h2>2. Your account and your organization</h2>
      <ul>
        <li>Register with an email address that belongs to you, and confirm it when asked.</li>
        <li>
          Keep your password, API keys and signing secrets to yourself. You answer for what is done
          with them. Revoke a key as soon as you suspect that others know it.
        </li>
        <li>
          Every organization has one owner. The owner and the admins invite members, give them roles
          and manage API keys, plans and webhooks. The owner answers for what members do in the name
          of the organization.
        </li>
      </ul>
      <h2>3. What the platform does</h2>
      <p>
        The gateway passes API calls on to the backends you register. On the way it checks API keys
        and limits, and it can cache answers and mask personal data. You stay responsible for your
        backend, for its content and for your right to offer it.
      </p>
      <p>
        Masking finds email addresses, phone numbers, card numbers and fields with known sensitive
        names. It cannot recognize all personal data, so do not make it your only protection.
      </p>
      <h2>4. What is not allowed</h2>
      <ul>
        <li>Using the platform for something illegal or against the rights of others.</li>
        <li>Registering a backend that you have no right to use.</li>
        <li>Attacking, scanning or overloading the platform, or other systems through it.</li>
        <li>Getting around limits, or pretending to be someone else.</li>
      </ul>
      <h2>5. Limits</h2>
      <p>
        Every plan has a number of requests per minute for the whole organization. Each API key and
        each API has a limit of its own as well. The body of a request may have up to 10 MB. The
        gateway refuses calls over a limit with an error code; the docs explain each code.
      </p>
      <h2>6. Plans and prices</h2>
      <ul>
        <li>
          An organization has one plan at a time. Buying another plan ends the current one at once.
        </li>
        <li>
          You pay the monthly fee in proportion to the time you had the plan in that month. You can
          cancel in the console at any time; the plan then ends at once.
        </li>
        <li>
          Only calls that were answered with 2xx and delivered in full are billed, answers from the
          cache included. Metered and tiered plans include 1,000 calls a month; fixed plans include
          every call. Months follow UTC.
        </li>
        <li>
          Changes to our price list do not change a plan you already have. A coupon counts for the
          plan it was used for, until that plan ends.
        </li>
        <li>Prices are in US dollars and do not include VAT.</li>
      </ul>
      <h2>7. Invoices and payment</h2>
      <p>
        An invoice is issued after the end of the month and adds 10% VAT. It also names the amount
        in Vietnamese dong. You pay that amount by bank transfer with the VietQR code in the
        console, once online payment is switched on. A person checks transfers that name no invoice,
        have another amount or arrive twice.
      </p>
      <p>
        If you think an invoice is wrong, open a support ticket. We can cancel an unpaid invoice and
        then give the reason.
      </p>
      <h2>8. Suspension</h2>
      <p>
        We may suspend an organization that breaks these terms, does not pay its invoices or
        endangers the platform. The gateway then refuses all its API calls. Members can still sign
        in, pay and ask for help, and the owner is told the reason. We may also lock the account of
        a user, who then can no longer sign in.
      </p>
      <h2>9. Access by our administrators</h2>
      <p>
        Administrators of the platform can see organizations and their members, invoices, payments,
        support tickets and the audit log. They may use this access only to help you, to handle
        billing, to keep the platform secure and to meet legal duties. Passwords and API keys are
        not visible to them. Changes they make are written to an audit log.
      </p>
      <h2>10. Webhooks</h2>
      <p>
        We try to deliver an event up to 8 times within about 21 hours. An event can arrive late,
        twice or in another order. Check its signature before you rely on it.
      </p>
      <h2>11. Availability</h2>
      <p>
        We do not promise a certain availability. The status page shows the current state of the
        platform.
      </p>
      <h2>12. Ending the use</h2>
      <p>
        You can stop at any time: cancel the plan and revoke the API keys. To have your account
        deleted, contact us. The privacy policy says which records we keep.
      </p>
      <h2>13. Still open</h2>
      <p>
        The legal review will settle liability, how we announce changes of terms and prices, the law
        that applies and where disputes are decided.
      </p>
      <h2>14. Contact</h2>
      <Contact />
    </>
  );
}

function Privacy() {
  return (
    <>
      <h2>1. About this policy</h2>
      <p>
        This policy covers this website, the console and the API gateway of SaaS API Platform. The
        legal name and the address of the operator will be added here before it takes effect.
      </p>
      <p>
        Calls through the gateway can contain personal data of your customers. Your organization
        decides what is sent and why; we process it only to pass the call on.
      </p>
      <h2>2. What we store</h2>
      <table>
        <thead>
          <tr>
            <th>Data</th>
            <th>What for</th>
            <th>How long</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              Account: email address, full name, password (only as a bcrypt hash), language, day the
              email address was confirmed
            </td>
            <td>Signing in, contacting you</td>
            <td>Until the account is deleted</td>
          </tr>
          <tr>
            <td>Organization: name, members and roles, email addresses of invited people</td>
            <td>Working together in the console</td>
            <td>As long as the organization exists</td>
          </tr>
          <tr>
            <td>
              Every API call: time, method, path without the query string, status, duration, API
              key, IP address of the caller
            </td>
            <td>Traces and logs in the console, finding faults and misuse</td>
            <td>30 days</td>
          </tr>
          <tr>
            <td>Calls that count for billing: API, time, status; no IP address</td>
            <td>Calculating and proving invoices</td>
            <td>No automatic deletion</td>
          </tr>
          <tr>
            <td>Plans, invoices and payments, with the bank&apos;s notice of each transfer</td>
            <td>Billing and accounting</td>
            <td>No automatic deletion</td>
          </tr>
          <tr>
            <td>
              Audit log: sign-ins and changes, with time, email address, IP address and browser
            </td>
            <td>Security, showing who changed what</td>
            <td>No automatic deletion</td>
          </tr>
          <tr>
            <td>Support tickets and their comments</td>
            <td>Answering you</td>
            <td>No automatic deletion</td>
          </tr>
          <tr>
            <td>Notifications in the console</td>
            <td>Keeping you informed</td>
            <td>90 days</td>
          </tr>
          <tr>
            <td>Webhooks: events that were sent and the start of your server&apos;s answer</td>
            <td>Showing deliveries, sending again</td>
            <td>30 days</td>
          </tr>
          <tr>
            <td>Counter of failed sign-ins</td>
            <td>Stopping people who guess passwords</td>
            <td>15 minutes</td>
          </tr>
          <tr>
            <td>Server log: path of requests that failed on our side, without the query string</td>
            <td>Finding faults</td>
            <td>Until newer entries overwrite it</td>
          </tr>
        </tbody>
      </table>
      <p>
        We do not store the content of API calls and answers, with one exception: when your
        organization turns on caching for an API, answers are kept for the time set there, at most
        24 hours. API keys are stored only as a hash and signing secrets only encrypted.
      </p>
      <h2>3. Cookies and browser storage</h2>
      <table>
        <thead>
          <tr>
            <th>Name</th>
            <th>What for</th>
            <th>How long</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <code>NEXT_LOCALE</code> (cookie of this website)
            </td>
            <td>The language you chose; set only when you choose one</td>
            <td>1 year</td>
          </tr>
          <tr>
            <td>
              <code>refresh_token</code> (cookie of the console)
            </td>
            <td>Keeps you signed in; scripts on the page cannot read it</td>
            <td>7 days</td>
          </tr>
          <tr>
            <td>
              <code>saas_lang</code> (local storage of the console)
            </td>
            <td>The language you chose</td>
            <td>Until you clear it</td>
          </tr>
          <tr>
            <td>
              <code>saas_reloaded_at</code> (session storage of the console)
            </td>
            <td>Loads a new version of the console only once</td>
            <td>Until you close the tab</td>
          </tr>
        </tbody>
      </table>
      <p>We use no cookies for advertising or for analytics.</p>
      <h2>4. Who receives data</h2>
      <ul>
        <li>
          <strong>Members of your organization</strong>, as far as their role allows. Owners and
          admins also see the audit log of the organization.
        </li>
        <li>
          <strong>Administrators of the platform</strong>, for the purposes named in the terms.
        </li>
        <li>
          <strong>The backend you call through the gateway</strong>: it receives the call and the IP
          address of the caller, but not the API key and no cookies.
        </li>
        <li>
          <strong>Google (Gmail)</strong> sends our emails, for example to confirm an address or to
          reset a password. It receives the email address and the text of the email.
        </li>
        <li>
          <strong>VietQR (img.vietqr.io)</strong>: when you open the payment code of an invoice,
          your browser loads the picture from there. VietQR sees your IP address, the amount and the
          invoice number.
        </li>
        <li>
          <strong>The company that hosts our servers.</strong> Its name and the country will be
          added here before this policy takes effect.
        </li>
      </ul>
      <p>We do not sell data and do not use it for advertising.</p>
      <h2>5. Your rights</h2>
      <p>
        You can change your name and your password in the console. You can also ask us which data we
        store about you, and ask us to correct or delete it. The console has no button to delete an
        account yet, so please contact us. We must keep some records, such as invoices, for as long
        as the law requires.
      </p>
      <h2>6. Contact</h2>
      <Contact />
    </>
  );
}

export const en: LegalBodies = { terms: Terms, privacy: Privacy };
