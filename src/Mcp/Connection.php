<?php
/**
 * Settings → Mizan · Claude: the connector's address, its state, and a
 * Disconnect button.
 *
 * @package Mizan
 */

declare( strict_types = 1 );

namespace Mizan\Mcp;

use Mizan\Rest\Controller;

defined( 'ABSPATH' ) || exit;

/**
 * Admin screen for the Claude connection.
 */
final class Connection {

	public const SLUG = 'mizan-claude';

	/**
	 * Hook WordPress.
	 */
	public static function register(): void {
		add_action( 'admin_menu', array( self::class, 'menu' ) );
		add_action( 'admin_post_mizan_claude_disconnect', array( self::class, 'disconnect' ) );
	}

	/**
	 * Menu entry under Settings.
	 */
	public static function menu(): void {
		add_options_page( __( 'Mizan · Claude', 'mizan' ), __( 'Mizan · Claude', 'mizan' ), Controller::CAPABILITY, self::SLUG, array( self::class, 'render' ) );
	}

	/**
	 * The screen.
	 */
	public static function render(): void {
		$connected = OAuth::connected();
		?>
		<div class="wrap">
			<h1><?php esc_html_e( 'Mizan · Claude connection', 'mizan' ); ?></h1>
			<?php // phpcs:ignore WordPress.Security.NonceVerification.Recommended -- display flag only. ?>
			<?php if ( isset( $_GET['disconnected'] ) ) : ?>
				<div class="notice notice-success"><p><?php esc_html_e( 'Disconnected. Claude can no longer read or change Mizan.', 'mizan' ); ?></p></div>
			<?php endif; ?>
			<p><?php esc_html_e( 'Add this address in Claude as a custom connector (Customize → Connectors → Add custom connector). Claude sends you back here to sign in and press Allow.', 'mizan' ); ?></p>
			<table class="form-table" role="presentation">
				<tr>
					<th scope="row"><?php esc_html_e( 'Connector address', 'mizan' ); ?></th>
					<td><input type="text" class="large-text code" readonly value="<?php echo esc_attr( OAuth::resource() ); ?>" onfocus="this.select()"></td>
				</tr>
				<tr>
					<th scope="row"><?php esc_html_e( 'State', 'mizan' ); ?></th>
					<td><?php echo $connected ? esc_html__( 'Connected', 'mizan' ) : esc_html__( 'Not connected', 'mizan' ); ?></td>
				</tr>
			</table>
			<p><?php esc_html_e( 'Claude can read your tasks and your week’s totals, add tasks, set your three, mark tasks done, add meals and plan your week’s meals. It can’t delete anything or change money, debts, goals, workouts or weigh-ins.', 'mizan' ); ?></p>
			<form method="post" action="<?php echo esc_url( admin_url( 'admin-post.php' ) ); ?>">
				<input type="hidden" name="action" value="mizan_claude_disconnect">
				<?php wp_nonce_field( 'mizan_claude_disconnect' ); ?>
				<?php submit_button( __( 'Disconnect Claude', 'mizan' ), 'secondary', 'submit', false, $connected ? array() : array( 'disabled' => 'disabled' ) ); ?>
			</form>
		</div>
		<?php
	}

	/**
	 * Revoke every token and client.
	 */
	public static function disconnect(): void {
		if ( ! current_user_can( Controller::CAPABILITY ) ) {
			wp_die( esc_html__( 'Not allowed.', 'mizan' ), 403 );
		}
		check_admin_referer( 'mizan_claude_disconnect' );
		OAuth::revoke_all();
		wp_safe_redirect( admin_url( 'options-general.php?page=' . self::SLUG . '&disconnected=1' ) );
		exit;
	}
}
