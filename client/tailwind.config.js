/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        cream: "#faf3e4",
        ink: "#141110",
        tomato: "#ef4a23",
        butter: "#ffd46e",
        sky: "#8fc6e8",
        pink: "#f6a9c2",
        sage: "#b9c48a",
      },
      fontFamily: {
        archivo: ['"Archivo"', "sans-serif"],
        playfair: ['"Playfair"', "serif"],
        yellowtail: ['"Yellowtail"', "cursive"],
        titan: ['"Titan One"', "cursive"],
      },
    },
  },
  plugins: [],
};
