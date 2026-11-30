const path = require('path');
const webpack = require('webpack');
const { version } = require('./package.json');

module.exports = {
    mode: 'production',
    entry: './src/index.js',
    output: {
        filename: 'shc-burgerbeeld.js',
        path: path.resolve(__dirname, 'dist'),
        clean: true
    },
    resolve: {
        extensions: ['.js']
    },
    optimization: {
        minimize: true
    },
    plugins: [new webpack.DefinePlugin({ __VERSION__: JSON.stringify(version) })],
    devtool: 'source-map',
    devServer: {
        static: {
            directory: path.join(__dirname, 'dist')
        },
        port: 5000,
        hot: true,
        open: false,
        compress: true,
        headers: {
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, PATCH, OPTIONS',
            'Access-Control-Allow-Headers': 'X-Requested-With, content-type, Authorization'
        }
    }
};