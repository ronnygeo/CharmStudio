// Wi-Fi, on only while a transfer is open (apps/CONTRACTS.md §3a):
//   Direct link: the charm's own WPA2 network "StoryCharm-XXXX", a new 16-character password and a new PIN
//                each time, 192.168.4.1. Opened by the app ("link on") or by Settings › Update without home Wi-Fi.
//                Closes itself after 2 minutes with no request.
//   Home Wi-Fi:  joins the network the app stored ("wifi set"), as storypin.local; push.py or the app send.
// Every request must carry the 6-digit PIN. The password and PIN reach the phone only over encrypted BLE,
// or on the charm's own screen when a parent opened it there.
#pragma once
#include <Arduino.h>

enum NetState { NET_OFF, NET_LINK, NET_JOINING, NET_READY, NET_FAILED };

void netBegin();                  // Settings › Update: home Wi-Fi when set, else the direct link
void netLink();                   // the direct link (access point)
void netStop();                   // Wi-Fi off
void netLoop();                   // call often while Wi-Fi is on
NetState netState();
bool netChanged();                // true once after the state or the status line changes
const char *netStatus();          // the last thing that happened ("wrote /c/c01/scene.spv")
String netAddress();
const char *netPin();
const char *netSsid();            // the direct link's network name
const char *netPass();            // the direct link's password
bool netIdle();                   // the direct link has had no request for 2 minutes
uint32_t netLastRequest();        // millis() of the last HTTP request
bool netHomeSet();                // home Wi-Fi is stored
bool netHomeSet(const char *ssid, const char *pass);   // store it after one bounded join; false = it did not join
void netHomeForget();
