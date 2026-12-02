# LexiSQL user guide

## Run and refine a query

In Query Intelligence, select **Automatic**, enter “Show pending criminal cases in Maharashtra,” and choose **Preview plan**. Review the interpreted filters and SQL. You can edit the structured plan before executing it. To narrow the result, ask “Only those filed before 2022,” then “Group them by court.” Keep **Use previous plan** selected while refining. Reset the conversation before starting with a clean state.

“Show old pending cases” asks for a filing cutoff. “Which cases were thrown out?” asks whether you mean final dismissal or denial of interim relief. The database does not verify who is in custody. Use the SQLite editor for precise queries and the evidence panel to see the schema and glossary used. The results panel displays explicit truncation if a cap is reached.

## Configure protected access

An administrator configures bearer tokens on the backend. Enter an assigned token under **Access**. Tokens are held for the current page session. Administrator access manages datasets, and researcher or administrator access runs experiments. Stenographers submit drafts, while reviewing officers approve them from a separate identity.

## Import or generate data

Select a fictional profile in Data Management. Profiles are 600, 10,000, 100,000, or 1,000,000 cases. The largest profile requires an explicit selection and can occupy substantial disk space.

For an authorized import, select a destination and enter the provenance label. CSV uses the chosen table and header fields. JSON accepts an array for one table or an object keyed by table name. Structured document JSON uses a `records` object keyed by table name. For renamed source columns, enter a JSON field map such as `{"court_name":"name"}`. Validate before committing. An invalid record rolls back its entire import. Review the outcome and provenance ID.

## Review a stenography draft

Type or paste a transcript, or use the browser microphone when it is supported. The local extractor recognizes explicit labels such as `Case number`, `Judge ID`, `Hearing date`, `Order type`, `Relief`, and `Directions`. Use ISO dates. Compare each extracted value with the transcript and complete missing fields only after verifying them.

Submit the draft as a stenographer. A separate reviewer opens **Review and history**, checks both the transcript and saved fields, explicitly confirms the check, and approves. A successful review records the order ID. Browser microphone statistics are based on that recording session. A draft or local approval is not a substitute for any legally required verification or filing.
