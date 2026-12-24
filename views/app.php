<?php
/**
 * The Mizan app document.
 *
 * Adapted from NovaWork's views/app.php (same header, tabs, bottom bar and
 * dialog markup, with the nw- styles). Alpine renders the dynamic parts and
 * sets text with x-text.
 *
 * @package Mizan
 */

use Mizan\App\Assets;

defined( 'ABSPATH' ) || exit;
?><!doctype html>
<html <?php language_attributes(); ?> class="nw-doc">
<head>
<meta charset="<?php bloginfo( 'charset' ); ?>">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex, nofollow">
<title><?php esc_html_e( 'Mizan', 'mizan' ); ?></title>
<?php
$mizan_fav = static function ( string $file ): string {
	// The file's modified time busts the browser's favicon cache on every change.
	return esc_url( MIZAN_URL . 'assets/favicon/' . $file . '?v=' . (string) filemtime( MIZAN_PATH . 'assets/favicon/' . $file ) );
};
?>
<link rel="icon" href="<?php echo $mizan_fav( 'favicon.svg' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside. ?>" type="image/svg+xml">
<link rel="icon" href="<?php echo $mizan_fav( 'favicon-32.png' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside. ?>" sizes="32x32" type="image/png">
<link rel="apple-touch-icon" href="<?php echo $mizan_fav( 'apple-touch-icon.png' ); // phpcs:ignore WordPress.Security.EscapeOutput.OutputNotEscaped -- escaped inside. ?>">
<link rel="manifest" href="<?php echo esc_url( \Mizan\App\Route::file_url( 'manifest.webmanifest' ) ); ?>">
<meta name="theme-color" content="#f7f5f2" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1a1918" media="(prefers-color-scheme: dark)">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Mizan">
<meta name="format-detection" content="telephone=no">
<?php Assets::head(); ?>
</head>
<body class="nw-body" x-data="mzApp" x-cloak>

<header class="nw-hdr" id="nw-hdr" :class="{ 'nw-stuck': stuck }">
	<div class="nw-hdr-in">
		<div class="nw-row1">
			<a class="nw-logo" href="#today" aria-label="<?php esc_attr_e( 'Mizan, Today', 'mizan' ); ?>"><span class="nw-mark mz-mark" aria-hidden="true"><i></i></span><?php esc_html_e( 'Mizan', 'mizan' ); ?></a>
			<div class="nw-right" id="nw-right">
				<button class="nw-btn nw-ghost nw-sm mz-desk" type="button" @click="window.dispatchEvent( new CustomEvent( 'mz:import' ) )"><?php esc_html_e( 'Import', 'mizan' ); ?></button>
				<button class="nw-btn nw-ghost nw-sm mz-desk" type="button" @click="window.dispatchEvent( new CustomEvent( 'mz:export' ) )" title="<?php esc_attr_e( 'Download everything (data and photos) as one .zip, to move to another site or keep as a backup', 'mizan' ); ?>"><?php esc_html_e( 'Export', 'mizan' ); ?></button>
				<a class="nw-btn nw-ghost nw-sm mz-desk" href="<?php echo esc_url( admin_url() ); ?>"><?php esc_html_e( 'WordPress', 'mizan' ); ?></a>
				<button class="nw-iconbtn nw-box" type="button" :aria-label="isDark() ? '<?php echo esc_js( __( 'Switch to light', 'mizan' ) ); ?>' : '<?php echo esc_js( __( 'Switch to dark', 'mizan' ) ); ?>'" x-html="isDark() ? ic('sun') : ic('moon')" @click="toggleTheme()"></button>
			</div>
		</div>
		<nav class="nw-tabs" id="nw-tabs" x-ref="tabs" aria-label="<?php esc_attr_e( 'Views', 'mizan' ); ?>">
			<span class="nw-ind" aria-hidden="true"></span>
			<template x-for="v in views" :key="v.key">
				<a class="nw-tab" :href="'#' + v.key" :data-view="v.key" :class="{ 'nw-on': $store.mz.view === v.key }" :aria-current="$store.mz.view === v.key ? 'page' : null"><span class="nw-swap" x-html="swapInner(v.icon)"></span><span x-text="v.label"></span><template x-if="v.key === 'inbox'"><span class="nw-count" x-show="inboxCount() > 0" x-text="inboxCount()"></span></template></a>
			</template>
		</nav>
	</div>
</header>

<aside class="mz-side" aria-label="<?php esc_attr_e( 'Mizan', 'mizan' ); ?>">
	<a class="nw-logo mz-side-logo" href="#today"><span class="nw-mark mz-mark" aria-hidden="true"><i></i></span><span><?php esc_html_e( 'Mizan', 'mizan' ); ?><small x-text="today()"></small></span></a>
	<div class="mz-side-sec"><?php esc_html_e( 'Workspace', 'mizan' ); ?></div>
	<nav class="mz-side-nav" aria-label="<?php esc_attr_e( 'Views', 'mizan' ); ?>">
		<template x-for="v in views" :key="v.key">
			<a class="mz-side-link" :href="'#' + v.key" :class="{ 'nw-on': $store.mz.view === v.key }" :aria-current="$store.mz.view === v.key ? 'page' : null"><span x-html="$store.mz.view === v.key ? icf(v.icon) : ic(v.icon)"></span><span class="nw-grow" x-text="v.label"></span><template x-if="v.key === 'inbox'"><span class="mz-side-n" x-show="inboxCount() > 0" x-text="inboxCount()"></span></template></a>
		</template>
	</nav>
	<div class="mz-side-sec"><?php esc_html_e( 'Areas', 'mizan' ); ?></div>
	<nav class="mz-side-nav" aria-label="<?php esc_attr_e( 'Areas', 'mizan' ); ?>">
		<template x-for="a in areas()" :key="a.key">
			<button class="mz-side-link mz-side-area" type="button" @click="openArea(a.key)" :style="'--nw-c: var(--nw-c-' + a.color + ')'"><i class="mz-side-dot" aria-hidden="true"></i><span class="nw-grow" x-text="a.label"></span><span class="mz-side-n" x-show="areaCount(a.key) > 0" x-text="areaCount(a.key)"></span></button>
		</template>
	</nav>
	<div class="mz-side-foot">
		<button class="mz-side-install" type="button" x-cloak x-show="$store.mz.canInstall" @click="window.dispatchEvent( new CustomEvent( 'mz:install' ) )"><span class="nw-swap" x-html="swapInner('download-simple')"></span><span class="nw-grow"><b><?php esc_html_e( 'Install Mizan', 'mizan' ); ?></b><small><?php esc_html_e( 'Its own window and Dock icon', 'mizan' ); ?></small></span></button>
		<div class="mz-side-tools">
			<button class="mz-side-tool" type="button" @click="window.dispatchEvent( new CustomEvent( 'mz:import' ) )"><?php esc_html_e( 'Import', 'mizan' ); ?></button>
			<button class="mz-side-tool" type="button" @click="window.dispatchEvent( new CustomEvent( 'mz:export' ) )"><?php esc_html_e( 'Export', 'mizan' ); ?></button>
			<a class="mz-side-tool" href="<?php echo esc_url( admin_url() ); ?>"><?php esc_html_e( 'WordPress', 'mizan' ); ?></a>
		</div>
		<div class="mz-side-me">
			<span class="mz-side-av" aria-hidden="true"><?php echo esc_html( mb_strtoupper( mb_substr( wp_get_current_user()->display_name, 0, 1 ) ) ); ?></span>
			<span class="nw-grow"><b><?php echo esc_html( wp_get_current_user()->display_name ); ?></b><small><?php esc_html_e( 'Your balance', 'mizan' ); ?></small></span>
			<button class="nw-iconbtn nw-box" type="button" :aria-label="isDark() ? '<?php echo esc_js( __( 'Switch to light', 'mizan' ) ); ?>' : '<?php echo esc_js( __( 'Switch to dark', 'mizan' ) ); ?>'" x-html="isDark() ? ic('sun') : ic('moon')" @click="toggleTheme()"></button>
		</div>
	</div>
</aside>

<main class="nw-wrap" id="nw-main"></main>

<nav class="nw-tabs nw-bn" id="nw-bn" x-ref="bn" aria-label="<?php esc_attr_e( 'Views', 'mizan' ); ?>">
	<template x-for="v in bnViews()" :key="v.key">
		<a class="nw-tab" :href="'#' + v.key" :data-view="v.key" :class="{ 'nw-on': $store.mz.view === v.key }" :aria-current="$store.mz.view === v.key ? 'page' : null"><span class="nw-swap" x-html="swapInner(v.icon)"></span><span x-text="v.label"></span><template x-if="v.key === 'inbox'"><span class="nw-count" x-show="inboxCount() > 0" x-text="inboxCount()"></span></template></a>
	</template>
	<button class="nw-tab" type="button" :class="{ 'nw-on': moreOn() }" @click="window.dispatchEvent( new CustomEvent( 'mz:more' ) )"><span class="nw-swap" x-html="swapInner('dots-three-outline')"></span><span><?php esc_html_e( 'More', 'mizan' ); ?></span></button>
</nav>

<dialog id="nw-dlg" aria-labelledby="nw-dlg-title"><form class="nw-dlg" id="nw-dlg-form" method="dialog"></form></dialog>

<?php wp_print_scripts( array( Assets::SCRIPT ) ); ?>
</body>
</html>
