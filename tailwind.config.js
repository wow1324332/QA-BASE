/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      screens: {
        md: '1024px', // 폴드8 펼친 화면(~900px)까지 무조건 모바일 레이아웃으로 인식!
      },
    },
  },
  plugins: [],
}
