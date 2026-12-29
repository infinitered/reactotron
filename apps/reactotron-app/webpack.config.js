const path = require("node:path")
const webpack = require("webpack")
const HtmlWebpackPlugin = require("html-webpack-plugin")

module.exports = (_, { mode }) => {
  const shared = {
    mode,
    context: __dirname,
    devtool: "source-map",
    resolve: {
      extensions: [".ts", ".tsx", ".js", ".json"],
      alias: {
        react: path.dirname(require.resolve("react/package.json")),
        "react-dom": path.dirname(require.resolve("react-dom/package.json")),
        "styled-components": path.dirname(require.resolve("styled-components/package.json")),
      },
    },
    node: { __dirname: false, __filename: false },
  }
  const typescript = {
    test: /\.tsx?$/,
    exclude: /node_modules/,
    use: {
      loader: "babel-loader",
      options: { presets: ["@babel/preset-react", "@babel/preset-typescript"] },
    },
  }

  return [
    {
      ...shared,
      name: "main",
      target: "electron45-main",
      entry: "./src/main/index.ts",
      output: { path: path.join(__dirname, "dist/main"), filename: "main.js", clean: true },
      module: { rules: [typescript] },
    },
    {
      ...shared,
      name: "renderer",
      target: "electron45-renderer",
      entry: "./src/renderer/index.tsx",
      resolve: {
        ...shared.resolve,
        alias: {
          ...shared.resolve.alias,
          // Use the server's Node implementation in the Node-enabled renderer.
          ws$: require.resolve("ws", {
            paths: [path.dirname(require.resolve("reactotron-core-server/package.json"))],
          }),
        },
      },
      output: { path: path.join(__dirname, "dist/renderer"), filename: "renderer.js", clean: true },
      module: {
        rules: [
          typescript,
          {
            test: /\.m?js$/,
            include: path.dirname(require.resolve("reactotron-core-ui/package.json")),
            resolve: { fullySpecified: false },
          },
          { test: /\.css$/, use: ["style-loader", "css-loader"] },
          { test: /\.png$/, type: "asset/resource" },
        ],
      },
      plugins: [
        new HtmlWebpackPlugin({ title: "Reactotron", template: "src/renderer/index.html" }),
        new webpack.IgnorePlugin({ resourceRegExp: /^(bufferutil|utf-8-validate)$/ }),
      ],
    },
  ]
}
