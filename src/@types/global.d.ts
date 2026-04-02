// Объявление модулей для CSS
declare module '*.css' {
  const content: { [className: string]: string };
  export default content;
}

// Если используешь SCSS/SASS:
declare module '*.scss' {
  const content: { [className: string]: string };
  export default content;
}
