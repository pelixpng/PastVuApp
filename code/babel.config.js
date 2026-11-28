module.exports = function (api) {
  api.cache(true)
  return {
    presets: ['babel-preset-expo'],
    plugins: ['react-native-worklets/plugin'],
    // Поля классов нашего кода — с set-семантикой (loose), как он и писался: сторы и модели
    // объявляют поля поверх полей базовых классов, а define-семантика меняла бы это поведение.
    // Только для нашего кода (в node_modules это ломало бы TS `declare`-поля).
    overrides: [
      {
        // Функция, а не RegExp: Metro вычисляет cache-key без filename, и
        // строковый/RegExp-паттерн там кидает ошибку. Функция получает undefined
        // и безопасно возвращает false.
        exclude: filename => !!filename && filename.includes('node_modules'),
        plugins: [
          ['@babel/plugin-transform-class-properties', { loose: true }],
          ['@babel/plugin-transform-private-methods', { loose: true }],
          ['@babel/plugin-transform-private-property-in-object', { loose: true }],
        ],
      },
    ],
  }
}
