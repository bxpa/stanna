# Stanna

Stanna is a privacy-focused browser extension that locally checks your inputs for Personally Identifiable Information (PII) before it is sent to AI chatbots or other websites.

## Features

- **Local Processing**: All checks run locally in your browser. No data is sent to external servers.
- **Built-in Patterns**: Stanna comes pre-configured to detect common PII such as Emails, Phone Numbers, Social Security Numbers, Credit Cards, IP Addresses, and more.
- **Protected Sites Management**: You can toggle which websites Stanna monitors your input on.
- **Custom Keywords & Patterns**: Easily add specific words or regex patterns to monitor and replace in your input fields.
- **Customizable Placeholders**: Define exactly what string replaces the detected PII (e.g., `[REDACTED]`, `[EMAIL]`).
- **Backup & Restore**: Export and import your extension settings to keep backups or easily transfer between browsers.

## Installation

### For Developers / Manual Installation

**Google Chrome / Brave / Edge:**
1. Clone or download this repository to your local machine:
   ```bash
   git clone https://github.com/your-username/stanna.git
   ```
2. Open your browser and go to `chrome://extensions/` (or `edge://extensions/`).
3. Enable **Developer mode** in the top right corner.
4. Click on **Load unpacked**.
5. Select the folder where you cloned/downloaded this repository.

**Firefox (Manifest V2):**
1. Open Firefox and go to `about:debugging#/runtime/this-firefox`.
2. Click on **Load Temporary Add-on**.
3. Select the `manifest.json` file from the directory where you cloned the repository.

## Usage

1. **Activate Stanna**: Click on the Stanna extension icon in your browser toolbar to add the current website to your protected sites list.
2. **Review Settings**: Click the **Full Settings** button in the popup to open the configuration page. Here you can configure Custom Patterns, Placeholders, Keywords, and modify your Protected Sites list.
3. Every time you type into an input field on a protected site, Stanna will quietly monitor your input based on your rules.

## Contributing

Contributions are what make the open-source community such an amazing place to learn, inspire, and create. Any contributions you make are **greatly appreciated**.

Please refer to the [CONTRIBUTING.md](CONTRIBUTING.md) for detailed guidelines.

## License

Distributed under the MIT License. See `LICENSE` for more information.
