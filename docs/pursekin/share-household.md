# Share a budget with your partner in Pursekin

> Also on the website: [pursekin.com/docs/share-household](https://pursekin.com/docs/share-household).

Invite your partner to your household with a link. They sign in with their own login and see the
same accounts, transactions and budgets, live.

**You need** the admin or owner role in the group, and a connection. The app calls a household a
**group**.

## Invite someone

1. Open the group menu: the letter at the top of the menu on a computer, **Account** on a phone.
   Choose **All groups**, then your group, then its **Members** tab.
2. Press **Invite**.
3. Choose the **Role**. For a partner, **Editor** is enough to add and change everything about the
   money.
4. If you like, type their **Email**. The link then works only for the account with that address.
   Turn on **Send the link to this email** to have Pursekin mail it.
5. **Expires after (days)** says how long the link works.
6. Press **Create invitation**.
7. Press **Copy invitation link** and send it to them. The link is shown only this once.

![The New invitation form with the Editor role chosen and an optional email](/shots/help-share-household.webp)

Your partner opens the link. If they already have an account, they sign in and press **Accept
invitation**. If they are new, they sign up<!-- cloud -->, and on the cloud that already puts them
in the household<!-- /cloud -->. On your own server, signing up puts them in the household when only
invited people may sign up (`SIGN_UP=invite`). If anyone may sign up on your server, they press
**Accept invitation** after signing up. They have an account of their own, so nobody shares a
password.

## What each role can do

| Role   | What they can do                                                        |
| ------ | ----------------------------------------------------------------------- |
| Viewer | See everything, change nothing.                                         |
| Editor | Also add and change accounts, transactions, categories and budgets.     |
| Admin  | Also invite people, change roles and change the household's settings.   |
| Owner  | Also <!-- cloud -->pay for the plan, <!-- /cloud -->export the data, and hand over or delete the group. |

To change a role, open the menu next to the person on the **Members** tab, and choose **Make
Editor** or another one. **Remove from group** is in the same menu.

## What they will see

Everyone in a group sees all of its accounts and transactions. There is no hidden account. To keep
something to yourself, make a second group with **New group** and put it there.<!-- cloud --> On the
cloud, each group needs a plan of its own.<!-- /cloud -->

## When something goes wrong

- **You closed the page before copying the link.** You can't see it again. Under **Pending
  invitations**, choose **Revoke** for that one and create another.
- **"This invitation can't be used".** It ran out, was revoked, or enough people have used it.
  Create a new one.
- **"This invitation was sent to a different email".** They signed in with another address. They can
  add yours to their profile and verify it, or you create an invitation without an email.
<!-- cloud -->

- **The group is full or has no plan.** The cloud plan covers up to 6 people, and inviting someone
  costs nothing extra. Without a plan, only the owner fits.

<!-- /cloud -->

- **You can't invite anyone.** Guest accounts and the public demo can't. Neither can a viewer or an
  editor.

## Next

- [Set a monthly budget](household-budgets.md)
- [Add expenses from Telegram](telegram-expenses.md)
- [How households work in Pursekin](https://pursekin.com/features/households)
