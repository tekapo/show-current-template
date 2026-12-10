const { defineConfig, devices } = require( '@playwright/test' );

module.exports = defineConfig( {
	testDir: 'e2e',
	// beforeAll で WordPress を起動する時間を含む
	timeout: 180000,
	workers: 1,
	reporter: 'list',
	projects: [ { name: 'chromium', use: { ...devices[ 'Desktop Chrome' ] } } ],
} );
