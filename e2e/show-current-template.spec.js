const { test, expect } = require( '@playwright/test' );

const PHP_VERSION = process.env.PHP_VERSION || '8.3';
const PLUGIN_DIR = '/wordpress/wp-content/plugins/show-current-template';

const NODE = '#wp-admin-bar-show_template_file_name_on_top';

// WordPress Playground (PHP の WebAssembly 版) でサイトを 1 つ起動する。
async function startSite( { login, theme } ) {
	const { runCLI } = await import( '@wp-playground/cli' );

	const steps = [
		{
			step: 'defineWpConfigConsts',
			consts: { WP_DEBUG: true, WP_DEBUG_DISPLAY: true },
		},
		{ step: 'activatePlugin', pluginPath: `${ PLUGIN_DIR }/show-current-template.php` },
	];
	if ( theme ) {
		steps.push( {
			step: 'installTheme',
			themeData: { resource: 'wordpress.org/themes', slug: theme },
			options: { activate: true },
		} );
	}

	return runCLI( {
		command: 'server',
		php: PHP_VERSION,
		wp: 'latest',
		port: 0,
		login,
		mount: [ { hostPath: process.cwd(), vfsPath: PLUGIN_DIR } ],
		blueprint: { steps },
	} );
}

// JS のエラーと、このプラグインが出した PHP の警告やエラーを集めながらトップページを開く。
async function openHome( page, site ) {
	const jsErrors = [];
	page.on( 'pageerror', ( error ) => jsErrors.push( error.message ) );

	await page.goto( new URL( '/', site.serverUrl ).href );

	await expect( page.locator( 'body' ) ).not.toContainText( /show-current-template\.php on line/ );
	return jsErrors;
}

test.describe( 'クラシックテーマ (ログイン中)', () => {
	let site;

	test.beforeAll( async () => {
		site = await startSite( { login: true, theme: 'twentytwentyone' } );
	} );
	test.afterAll( async () => {
		await site?.[ Symbol.asyncDispose ]();
	} );

	test( 'ツールバーにテンプレートの情報が出る', async ( { page } ) => {
		const jsErrors = await openHome( page, site );

		await expect( page.locator( `${ NODE } > .ab-item` ) ).toContainText( /Template: \S+\.php/ );
		await expect( page.locator( '#wp-admin-bar-template_relative_path' ) ).toContainText(
			'themes/twentytwentyone/'
		);
		// ツールバーは footer.php より先に出力されるので、PHP だけでは一覧に footer.php が入らない。
		// replace.js がフッターの一覧に差し替えると現れる。
		await expect( page.locator( '#included-files-list' ) ).toContainText(
			'themes/twentytwentyone/footer.php'
		);
		expect( jsErrors ).toEqual( [] );
	} );
} );

test.describe( 'ブロックテーマ (ログイン中)', () => {
	let site;

	test.beforeAll( async () => {
		// WordPress の既定テーマ (ブロックテーマ) のまま
		site = await startSite( { login: true } );
	} );
	test.afterAll( async () => {
		await site?.[ Symbol.asyncDispose ]();
	} );

	test( 'ブロックテーマであることを表示する', async ( { page } ) => {
		const jsErrors = await openHome( page, site );

		await expect( page.locator( `${ NODE } > .ab-item` ) ).toContainText( '!!Block Theme!!' );
		expect( jsErrors ).toEqual( [] );
	} );
} );

test.describe( '未ログイン', () => {
	let site;

	test.beforeAll( async () => {
		site = await startSite( { login: false, theme: 'twentytwentyone' } );
	} );
	test.afterAll( async () => {
		await site?.[ Symbol.asyncDispose ]();
	} );

	test( 'テンプレートの情報を出さない', async ( { page } ) => {
		const jsErrors = await openHome( page, site );

		await expect( page.locator( 'body' ) ).toBeVisible();
		await expect( page.locator( NODE ) ).toHaveCount( 0 );
		await expect( page.locator( '#included-files-fie-on-wp-footer' ) ).toHaveCount( 0 );
		expect( jsErrors ).toEqual( [] );
	} );
} );
