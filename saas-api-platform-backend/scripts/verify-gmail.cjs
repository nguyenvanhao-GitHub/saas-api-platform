// Verify authentication only. Never send a message or print provider errors.
const nodemailer = require('nodemailer');
const transport = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  tls: { minVersion: 'TLSv1.2' },
  connectionTimeout: 10000,
  greetingTimeout: 8000,
  socketTimeout: 12000,
});
transport
  .verify()
  .then(() => {
    console.log('Gmail SMTP verified. No mail sent.');
  })
  .catch((error) => {
    process.exitCode = error.code === 'EAUTH' ? 2 : 1;
    console.error(
      error.code === 'EAUTH' ? 'Gmail authentication refused.' : 'SMTP connection failed.',
    );
  })
  .finally(() => transport.close());
