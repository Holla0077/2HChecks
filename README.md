# 2HChecks

A React-based web application for designing and printing professional checks in standard full-size format (8.5" x 11" check stock). Supports personal, business, and cashier's checks with MICR encoding for bank compliance.

![Check Preview](screenshots/preview.png)

## ✨ Features

### Check Types
- **Personal Checks** – Individual accounts with customizable name and address
- **Business Checks** – Company branding with logo placement and multiple signature lines
- **Cashier's Checks** – Bank-drawn checks with remitter and payee fields

### Design & Printing
- 📄 **Full-Size Output** – Designed for standard letter-sized check stock (3 per page)
- 🔤 **MICR Encoding** – E-13B font support for routing and account numbers
- 🖼️ **Logo Upload** – Add business logos or personal images
- ✍️ **Signature Support** – Upload and position signature images
- 📏 **Precise Alignment** – Fine-tune positioning for perfect printing results
- 📑 **PDF Export** – Download checks as print-ready PDF files

### Print Modes
- 🏦 **Print Blank on Check Paper** – Outputs only check data (text, MICR line, signature, logo) with transparent background for printing on pre-printed check stock
- 📱 **Print with Background** – Includes full check design with colored background options (Light Blue, Light Yellow, Light Green) for printing on plain paper—perfect for mobile check deposits

### Management
- 👥 **Payee Database** – Save and quickly select frequent recipients
- 📊 **Check Register** – Track all issued checks with running balance
- 💾 **Template Saving** – Save multiple check designs for different accounts

## 🚀 Live Demo

Try it on Replit: [Design & Print Studio](https://replit.com/@ecosystem09/Design-Print-Studio)

## 📸 Screenshots

| Personal Check | Business Check | Cashier's Check |
|:---:|:---:|:---:|
| ![Personal](screenshots/personal.png) | ![Business](screenshots/business.png) | ![Cashiers](screenshots/cashiers.png) |

### Print Mode Examples

| Blank on Check Paper | Light Blue Background | Light Yellow Background | Light Green Background |
|:---:|:---:|:---:|:---:|
| ![Blank](screenshots/print-blank.png) | ![Blue](screenshots/print-blue.png) | ![Yellow](screenshots/print-yellow.png) | ![Green](screenshots/print-green.png) |

## 🛠️ Tech Stack

- **Framework**: React 18 with TypeScript
- **Build Tool**: Vite
- **Package Manager**: pnpm
- **Styling**: CSS Modules / Tailwind CSS
- **PDF Generation**: jsPDF / pdf-lib
- **State Management**: React Hooks

## 📦 Installation

```bash
# Clone the repository
git clone https://github.com/Holla0077/2HChecks.git
cd 2HChecks

# Install dependencies
pnpm install

# Start development server
pnpm dev

# Build for production
pnpm build
