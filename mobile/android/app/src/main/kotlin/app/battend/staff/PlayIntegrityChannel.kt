package app.battend.staff

import android.content.Context
import com.google.android.play.core.integrity.IntegrityManagerFactory
import com.google.android.play.core.integrity.StandardIntegrityException
import com.google.android.play.core.integrity.StandardIntegrityManager
import com.google.android.play.core.integrity.StandardIntegrityManager.PrepareIntegrityTokenRequest
import com.google.android.play.core.integrity.StandardIntegrityManager.StandardIntegrityTokenProvider
import com.google.android.play.core.integrity.StandardIntegrityManager.StandardIntegrityTokenRequest
import com.google.android.play.core.integrity.model.StandardIntegrityErrorCode
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

/**
 * Minimal bridge to the Play Integrity API "standard request" flow.
 *
 * Dart computes requestHash = base64url_no_padding(SHA256(UTF8(challenge)))
 * and passes it here unchanged. The opaque token is returned to Dart and sent
 * to the B-Attend server, which decodes and evaluates it. Nothing is decided
 * on the device.
 *
 * Methods:
 *  - prepare(cloudProjectNumber)              warms up the token provider
 *  - requestToken(cloudProjectNumber, requestHash) -> String token
 */
class PlayIntegrityChannel(context: Context) : MethodChannel.MethodCallHandler {
    companion object {
        const val CHANNEL = "app.battend.staff/play_integrity"
    }

    private val manager: StandardIntegrityManager = IntegrityManagerFactory.createStandard(context)
    private var provider: StandardIntegrityTokenProvider? = null
    private var providerProjectNumber: Long? = null

    fun attach(messenger: BinaryMessenger) {
        MethodChannel(messenger, CHANNEL).setMethodCallHandler(this)
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        val projectNumber = (call.argument<Any>("cloudProjectNumber") as? Number)?.toLong()
        if (call.method != "prepare" && call.method != "requestToken") {
            result.notImplemented()
            return
        }
        if (projectNumber == null || projectNumber <= 0L) {
            result.error("MISSING_CLOUD_PROJECT_NUMBER", "cloudProjectNumber is required", null)
            return
        }
        when (call.method) {
            "prepare" -> prepare(projectNumber, { result.success(null) }, { error -> fail(result, error) })
            "requestToken" -> {
                val requestHash = call.argument<String>("requestHash")
                if (requestHash.isNullOrEmpty()) {
                    result.error("MISSING_REQUEST_HASH", "requestHash is required", null)
                    return
                }
                requestToken(projectNumber, requestHash, result, retried = false)
            }
        }
    }

    private fun prepare(
        projectNumber: Long,
        onReady: (StandardIntegrityTokenProvider) -> Unit,
        onError: (Exception) -> Unit,
    ) {
        val existing = provider
        if (existing != null && providerProjectNumber == projectNumber) {
            onReady(existing)
            return
        }
        manager.prepareIntegrityToken(
            PrepareIntegrityTokenRequest.builder().setCloudProjectNumber(projectNumber).build(),
        )
            .addOnSuccessListener { prepared ->
                provider = prepared
                providerProjectNumber = projectNumber
                onReady(prepared)
            }
            .addOnFailureListener { error -> onError(error) }
    }

    private fun requestToken(
        projectNumber: Long,
        requestHash: String,
        result: MethodChannel.Result,
        retried: Boolean,
    ) {
        prepare(projectNumber, { prepared ->
            prepared.request(StandardIntegrityTokenRequest.builder().setRequestHash(requestHash).build())
                .addOnSuccessListener { response -> result.success(response.token()) }
                .addOnFailureListener { error ->
                    val providerExpired = error is StandardIntegrityException &&
                        error.errorCode == StandardIntegrityErrorCode.INTEGRITY_TOKEN_PROVIDER_INVALID
                    if (providerExpired && !retried) {
                        provider = null
                        requestToken(projectNumber, requestHash, result, retried = true)
                    } else {
                        fail(result, error)
                    }
                }
        }, { error -> fail(result, error) })
    }

    private fun fail(result: MethodChannel.Result, error: Exception) {
        val code = if (error is StandardIntegrityException) {
            "PLAY_INTEGRITY_${error.errorCode}"
        } else {
            "PLAY_INTEGRITY_ERROR"
        }
        result.error(code, error.message, null)
    }
}
