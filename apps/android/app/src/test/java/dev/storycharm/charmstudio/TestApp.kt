package dev.storycharm.charmstudio

import android.app.Application

/** Robolectric application: builds the real graph, minus notification channels. */
class TestApp : Application() {
    override fun onCreate() { super.onCreate(); CharmApp.install(AppGraph(this)) }
}
