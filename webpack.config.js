const path = require("path");
const CopyPlugin = require("copy-webpack-plugin");

module.exports = {
	mode: "development",
	devtool: false,
	entry: "./src/index.ts",
	output: {
		path: path.resolve(__dirname, "dist"),
		filename: "main.js",
		library: { name: "AraxxorAssist", type: "umd" }
	},
	resolve: {
		extensions: [".wasm", ".tsx", ".ts", ".mjs", ".jsx", ".js"]
	},
	module: {
		rules: [
			{ test: /\.tsx?$/, loader: "ts-loader" },
			{ test: /\.css$/, use: ["style-loader", "css-loader"] },
			{ test: /\.data\.png$/, loader: "alt1/imagedata-loader", type: "javascript/auto" },
			{ test: /\.fontmeta\.json$/, loader: "alt1/font-loader", type: "javascript/auto" },
			{ test: /\.(png|jpg|jpeg|gif|webp|wav|mp3|ogg)$/, type: "asset/resource" }
		]
	},
	// Node-only optional deps of the alt1 package; never executed in the browser/Alt1.
	externals: { sharp: "commonjs sharp", canvas: "commonjs canvas", "electron/common": "commonjs electron/common" },
	plugins: [
		new CopyPlugin({
			patterns: [
				{ from: "src/index.html", to: "index.html" },
				{ from: "src/appconfig.json", to: "appconfig.json" },
				{ from: "src/icon.png", to: "icon.png" },
				{ from: "src/audio", to: "audio", noErrorOnMissing: true }
			]
		})
	]
};
