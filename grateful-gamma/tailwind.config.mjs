/** @type {import('tailwindcss').Config} */
export default {
    content: ['./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}'],
    theme: {
        extend: {
            colors: {
                brand: {
                    primary: '#9600E1',   // Morado principal 
                    dark: '#2D0050',      // Morado oscuro 
                    surface: '#EDE8FF',   // Lavanda corporativa 
                    title: '#1A1A1A',     // Negro título [cite: 133]
                    text: '#333333',      // Texto oscuro [cite: 133]
                    border: '#DDDDDD',    // Gris borde [cite: 136]
                    light: '#FAFAFA',     // Gris muy claro [cite: 136]
                }
            },
            fontFamily: {
                sans: ['Arial', 'sans-serif'], // Fuente estándar para documentos [cite: 120]
            }
        },
    },
    plugins: [],
}