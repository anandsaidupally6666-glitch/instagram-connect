# Connect Instagram page

A small Node.js app with a "Connect Instagram" button. It uses the Instagram API with Unified Login.

## What you need

- Node.js 20.6 or newer
- A Meta app that belongs to a business portfolio, where you are an admin
- An Instagram Business or Creator account for testing
- An HTTPS address for your app

## 1. Get an HTTPS address

For testing on your computer, you can use a tunnel tool such as ngrok:

    ngrok http 3000

Copy the address that starts with `https://`.

## 2. Set up the Meta app

1. Open your app on https://developers.facebook.com/.
2. Go to **Use cases > Manage messaging & content on Instagram > Customize > API setup with Unified login**.
3. Select **Create new configuration**. Make sure it includes the `instagram_basic` permission.
4. In **Redirect URL**, enter your HTTPS address followed by `/callback`, then save.
5. Copy the **Configuration ID**.
6. Copy the **App ID** and **App Secret** from the app's basic settings. Use the Meta app values, not the Instagram app values.
7. Under **Generate access tokens**, add your Instagram account as a tester and accept the invite.

## 3. Create a file named .env

Put it next to `server.js`:

    META_APP_ID=your_app_id
    META_APP_SECRET=your_app_secret
    CONFIG_ID=your_configuration_id
    REDIRECT_URI=https://your-address/callback

Keep this file private. Do not upload it to GitHub.

## 4. Run

https://YOUR-PUBLIC-API-HOST/webhooks/razorpay


Open your **HTTPS** address (not `localhost`) and press **Connect Instagram**.

## Before real users use it

- Save tokens in a database, encrypted. Now they are kept in memory and lost on restart.
- Put this page behind your own app's login, and save which user connected which account.
- To connect accounts that are not yours, Meta requires **App Review** and **Business Verification**.
