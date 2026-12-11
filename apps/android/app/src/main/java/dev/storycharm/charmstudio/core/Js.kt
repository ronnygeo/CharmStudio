package dev.storycharm.charmstudio.core

import org.json.JSONObject

/** The JavaScript the shell evaluates in the core's WebView. Pure strings, so they are unit-tested. */
object Js {
    private const val POST = "CharmNative.post"

    private fun lit(o: JSONObject) = o.toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")

    /** `validate({story})` resolves; the answer is posted back as a `validated` message. */
    fun validate(reqId: Int, story: String): String {
        val arg = lit(JSONObject().put("story", story))
        return "(function(){Promise.resolve().then(function(){return window.charmCore.validate($arg)})" +
            ".then(function(r){$POST(JSON.stringify({type:'validated',id:$reqId,result:r}))}," +
            "function(e){$POST(JSON.stringify({type:'validated',id:$reqId,error:String(e&&e.message||e)}))})})()"
    }

    fun build(story: String, voice: Boolean): String {
        val arg = lit(JSONObject().put("story", story).put("voice", voice))
        return "(function(){Promise.resolve().then(function(){return window.charmCore.build($arg)})" +
            ".catch(function(e){$POST(JSON.stringify({type:'error',message:String(e&&e.message||e)}))})})()"
    }

    /** The phone could not voice this line: the core keeps it silent and carries on (CONTRACTS §4). */
    fun voiceFailed(id: String, error: String): String =
        "window.charmCore.voiceResult(" + lit(JSONObject().put("id", id).put("error", error)) + ")"

    fun voiceResult(id: String, sampleRate: Int, pcmB64: String): String =
        "window.charmCore.voiceResult(" + lit(JSONObject().put("id", id).put("sampleRate", sampleRate).put("pcm16", pcmB64)) + ")"

    /** Puts a story into the playable preview page. The text goes in as JSON, so nothing in it can end the script early. */
    fun explore(story: String): String = "charmPreview.load(" + lit(JSONObject().put("story", story)) + ".story)"

    /** GOT: Chromium encodes canvas.toBlob in idle time, and a hidden page never reports any: each picture waited out a
     *  timeout, about a second, with the processor idle. toDataURL encodes at once, with the same encoder. */
    const val PICTURES_AT_ONCE = "HTMLCanvasElement.prototype.toBlob=function(done,type,q){" +
        "var u=this.toDataURL(type,q),i=u.indexOf(','),b=atob(u.slice(i+1)),a=new Uint8Array(b.length);" +
        "for(var k=0;k<b.length;k++)a[k]=b.charCodeAt(k);" +
        "done(b.length?new Blob([a],{type:u.slice(5,u.indexOf(';'))}):null)}"

    const val CANCEL = "window.charmCore.cancel()"
}
