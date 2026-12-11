"use strict";

$(function () {
    console.log("MessageHub.js loaded");

    const ReactionType = Object.freeze({
        Like: "Like",
        Dislike: "Dislike"
    })

    // Global configuration for announcement frequency (in days) - will be set from backend
    let announcementFrequencyDays = 0; // default value

    const $modal = $('#message-hub-announcements-modal');
    const fetchUrl = $modal.attr("fetch-url");
    const markAsReadUrl = $modal.attr("mark-as-read-url");
    const reactUrl = $modal.attr("react-url");
    const removeReactionUrl = $modal.attr("remove-reaction-url");
    const ckContentUrl = $modal.attr("ck-content-url");
    const storedAnnouncementsKey = "MessageHub_ReadLater_Announcements";
    const widgetButton = $('#message-hub-widget');
    const sidePanel = $('.message-hub-slidepanel');
    const fetchHistoryUrl = sidePanel.attr("fetch-histories-url");
    let activeItem = null;
    let page = 1;
    let doneInfiniteScroll = false;
    let isFetchingHistories = false;

    // Robust iframe height calculation with retry logic
    const setIframeHeight = function (iframe, indicatorsHeight = 0) {
        const calculateHeight = () => {
            try {
                const doc = iframe.contentDocument || iframe.contentWindow?.document;
                if (!doc) return 0;
                const html = doc.documentElement;
                const height = html?.offsetHeight;
                return height;
            } catch (ex) {
                console.error('Error calculating iframe height:', ex);
                return 0;
            }
        };

        let attempts = 0;
        const maxAttempts = 30; // Try for about 0.5-1 second

        const trySetHeight = () => {
            const height = calculateHeight();

            if (height > 0) {
                iframe.style.height = (height + indicatorsHeight) + 'px';
                return true;
            }

            attempts++;
            if (attempts < maxAttempts) {
                requestAnimationFrame(trySetHeight);
            } else {
                console.warn('Unable to calculate iframe height after ' + maxAttempts + ' attempts, using fallback');
                iframe.style.height = (50 + indicatorsHeight) + 'px';
            }
            return false;
        };

        trySetHeight();
    };

    const readLater = function () {
        const ids = ($modal.data("announcement-ids").toString() || '').split(",");
        if (ids.length == 0)
            return;
        const readLaterString = localStorage.getItem(storedAnnouncementsKey);
        let storedIds = [];
        if (readLaterString) {
            const now = Date.now();
            const readLaterIds = JSON.parse(readLaterString);
            // clear expired items - use global frequency
            const frequencyInMs = announcementFrequencyDays * 24 * 3600 * 1000;
            storedIds = readLaterIds.filter(x => {
                return x.dt + frequencyInMs > now;
            });
        }

        // Store announcements with current timestamp
        localStorage.setItem(storedAnnouncementsKey, JSON.stringify(storedIds.concat(ids.map(x => {
            return {
                id: x,
                dt: Date.now()
            };
        }))));
    }

    const init = function () {
        $.ajax({
            url: fetchUrl,
            type: "GET",
            contentType: "application/json; charset=utf-8",
            data: {
                currentUrl: window.location.pathname.replace(/\/$/, "")
            },
            error: function (err, msg) {
                console.log(err);
                console.log(msg);
            },
            success: function (data) {
                // Set the frequency from backend response
                if (data.IsSuccess && data.Payload && data.Payload.FrequencyInDays) {
                    announcementFrequencyDays = data.Payload.FrequencyInDays;
                }

                for (let reactionType in ReactionType) {
                    $modal.find(`.btn-${reactionType.toLowerCase()}`).on('click', react);
                };

                $modal.find('.close').on('click', readLater);

                if (data.IsSuccess && data.Payload.Announcements.length > 0) {
                    const announcements = applyFilter(data);
                    if (announcements.length == 0)
                        return;

                    $modal.data("announcement-ids", announcements.map(x => x.Id).join());
                    $modal.data("announcements-data", JSON.stringify(announcements));
                    $modal.attr("data-has-content", true)
                    activeItem = announcements[0];
                    setTitle();
                    setReactions();

                    const inner = announcements.map((x, index) => {
                        const active = index == 0 ? ' active' : '';
                        return `<div class="item${active}"
                            data-id="${x.Id}"
                            id="message-hub-announcements-carousel-item-${x.Id}">
                            </div>`;
                    }).join('')
                    const indicators = announcements.map((x, index) => {
                        const active = index == 0 ? 'class = "active"' : '';
                        return `<li data-target="#message-hub-announcements-carousel" ${active} data-slide-to="${index}"></li>`
                    }).join('')

                    // Only show indicators if there are multiple announcements
                    const indicatorsSection = announcements.length > 1 ?
                        `<ol class="carousel-indicators">${indicators}</ol>` : '';

                    // Only show controls if there are multiple announcements
                    const controlsSection = announcements.length > 1 ?
                        `<a class="left carousel-control" href="#message-hub-announcements-carousel" data-slide="prev">
                            <span class="fa fa-chevron-left"></span>
                            <span class="sr-only">Previous</span>
                        </a>
                        <a class="right carousel-control" href="#message-hub-announcements-carousel" data-slide="next">
                            <span class="fa fa-chevron-right"></span>
                            <span class="sr-only">Next</span>
                        </a>` : '';

                    const div = `<div id="message-hub-announcements-carousel" class="carousel slide" data-interval="false" data-bs-interval="false" data-ride="carousel">
                            <!-- Indicators -->
                            ${indicatorsSection}
                            <!-- Wrapper for slides -->
                            <div class="carousel-inner">${inner}</div>
                            <!-- Left and right controls -->
                            ${controlsSection}
                        </div>`;

                    $modal.find('.modal-body').html(div);
                    const $modelActions = $modal.find('#message-hub-announcements-modal-actions');
                    if ($modelActions.length > 0) {
                        if (announcements.length > 1) {
                            $modelActions.append(`
                                <button type="button" class="btn btn-mark-all-as-read">Mark All as Read</button>
                                <div role="separator" class="divider separator-mark-all-as-read"></div>
                            `);
                        }
                        $modelActions.append(`<button type="button" class="btn btn-primary btn-mark-as-read">Mark as Read</button>`)
                        $modelActions.find('.btn-mark-all-as-read').on('click', () => markAsRead(true)); //markAll = true
                        $modelActions.find('.btn-mark-as-read').on('click', () => markAsRead(false)); //markAll = false
                    } else {
                        const $btnMarkAsRead = $modal.find('.btn-mark-as-read');
                        if ($btnMarkAsRead.length > 0) {
                            $btnMarkAsRead.on('click', () => markAsRead(true)); //markAll = true //old logic
                        }
                    }

                    setContent(announcements);
                    $modal.modal({
                        backdrop: 'static',
                        keyboard: false
                    });
                }
            },
            complete: function () {
                initSidePanel();
            }
        });
    }

    const setContent = function (announcements) {
        for (let obj of announcements) {
            const div = $modal.find(`#message-hub-announcements-carousel-item-${obj.Id}`);
            const iframe = document.createElement("iframe");
            iframe.srcdoc = `<!DOCTYPE html>
                        <head>
                            <link rel="stylesheet" href="${ckContentUrl}" type="text/css">
                        </head>
                        <body><div class="ck ck-content">${obj.Content}</div></body>`;

            iframe.onload = function () {
                const indicators = $('#message-hub-announcements-carousel .carousel-indicators');
                const indicatorsHeight = indicators.length > 0 ? indicators.outerHeight() : 0;
                setIframeHeight(iframe, indicatorsHeight);
            }
            div.append(iframe);
        }

        $('#message-hub-announcements-carousel').on('slide.bs.carousel', function (e, i, o, u, x) {
            const next = $(e.relatedTarget);
            const id = next.attr('data-id');
            activeItem = announcements.find(x => x.Id == id);
            if (activeItem) {
                setTitle();
                setReactions();
            }

            // Resize the next slide's iframe
            const nextIframe = next.find('iframe')[0];
            if (nextIframe) {
                requestAnimationFrame(() => {
                    const indicators = $('#message-hub-announcements-carousel .carousel-indicators');
                    const indicatorsHeight = indicators.length > 0 ? indicators.outerHeight() : 0;

                    setIframeHeight(nextIframe, indicatorsHeight);
                });
            }
        })
    }
    const toDate = function (jsonDate) {
        jsonDate = jsonDate.match(/\d+/);
        return new Date(parseInt(jsonDate));
    }
    const padTo2Digits = function (num) {
        return num.toString().padStart(2, '0');
    }
    const formatDate = function (date) {
        return [
            padTo2Digits(date.getDate()),
            padTo2Digits(date.getMonth() + 1),
            date.getFullYear(),
        ].join('/');
    }
    const setTitle = function () {
        const publicationDate = formatDate(toDate(activeItem.PublicationDate || activeItem.CreatedDate))
        $modal.find('.modal-title').html(activeItem.Subject);
        $modal.find('.modal-title-caption').html(`Created by: ${activeItem.CreatedBy}&nbsp;&nbsp;&nbsp;|&nbsp;&nbsp;&nbsp;Published on: ${publicationDate}`);
    }
    const setReactions = function () {
        if (!$modal.data('is-history')) {
            if (!activeItem.IsReactionEnabled) {
                $modal.find(`.reactions`).hide();
                return;
            }
            $modal.find(`.reactions`).show();
            for (let reactionType in ReactionType) {
                $modal.find(`.btn-${reactionType.toLowerCase()}`).removeClass('active');
                $modal.find(`.${reactionType.toLowerCase()}-count`).html(activeItem[reactionType + 's'] ?? 0);
            };
            $modal.find(`.btn-${activeItem.CurrentUserReaction?.toLowerCase()}`).addClass('active');
        } else {
            if (getCurrentHistoryDataComponent('.is-reaction-enabled').html() === "false") {
                $modal.find(`.reactions`).hide();
                return;
            }
            $modal.find(`.reactions`).show();
            for (let reactionType in ReactionType) {
                $modal.find(`.btn-${reactionType.toLowerCase()}`).removeClass('active');
                $modal.find(`.${reactionType.toLowerCase()}-count`).html(getCurrentHistoryDataComponent(`.${reactionType.toLowerCase()}s`).html());
            };
            const currentReaction = getCurrentHistoryDataComponent(".current-reaction").html();
            $modal.find(`.btn-${currentReaction.toLowerCase()}`).addClass('active');
        }
    }

    const applyFilter = function (data) {
        let announcements = data.Payload.Announcements;
        const readLaterString = localStorage.getItem(storedAnnouncementsKey);
        if (readLaterString) {
            const now = Date.now();
            const readLaterIds = JSON.parse(readLaterString);
            const frequencyInMs = announcementFrequencyDays * 24 * 3600 * 1000;
            announcements = announcements.filter(x => {
                const v = readLaterIds.find(r => r.id == x.Id);
                if (!v) return true;

                // Use the global frequency for all announcements
                return v.dt + frequencyInMs < now;
            });
        }
        return announcements;
    }
    const updateReactions = function (newReactionType) {
        if (!$modal.data('is-history')) {
            const currentReactionType = activeItem.CurrentUserReaction;
            activeItem.CurrentUserReaction = newReactionType;
            if (currentReactionType)
                activeItem[currentReactionType + 's']--;
            if (newReactionType)
                activeItem[newReactionType + 's']++;
        } else {
            const currentUserReaction = getCurrentHistoryDataComponent(".current-reaction");
            if (currentUserReaction.html()) {
                const currentReactions = getCurrentHistoryDataComponent(`.${currentUserReaction.html().toLowerCase()}s`);
                currentReactions.html(parseInt(currentReactions.html()) - 1);
            }
            currentUserReaction.html(newReactionType);
            if (newReactionType) {
                const newReactions = getCurrentHistoryDataComponent(`.${newReactionType.toLowerCase()}s`);
                newReactions.html(parseInt(newReactions.html()) + 1);
            }
        }
    }
    const getCurrentHistoryDataComponent = function (data) {
        const id = $modal.data("announcement-ids");
        const container = $(`#announcement-content-${id}`);
        return container.find(data);
    }
    const buildFormData = function (data) {
        const fd = new FormData();
        for (let key in data) {
            if (Array.isArray(data[key])) {
                for (let item of data[key]) {
                    fd.append(key, item);
                }
            } else {
                fd.append(key, data[key]);
            }
        }
        const antiForgeryToken = $modal.find('input[name="__RequestVerificationToken"]').val();
        fd.append('__RequestVerificationToken', antiForgeryToken);
        return fd;
    }
    const react = function (event) {
        const reactionType = $(event.currentTarget).data("reaction-type");
        const currentReaction = activeItem?.CurrentUserReaction || getCurrentHistoryDataComponent(".current-reaction").html();
        const id = activeItem?.Id || $modal.data("announcement-ids");
        if (currentReaction !== reactionType) {
            updateReactions(reactionType);
            setReactions();
            const fd = buildFormData({
                id: id,
                typeId: reactionType
            });
            $.ajax({
                url: reactUrl,
                type: "POST",
                contentType: false,
                processData: false,
                data: fd,
                error: function (err, msg) {
                    console.log(err);
                    console.log(msg);
                }
            })
        }
        // If the user has already reacted with the same reaction type, remove the reaction
        else {
            updateReactions(null);
            setReactions();
            const fd = buildFormData({
                id: id
            });
            $.ajax({
                url: removeReactionUrl,
                type: "DELETE",
                contentType: false,
                processData: false,
                data: fd,
                error: function (err, msg) {
                    console.log(err);
                    console.log(msg);
                }
            })
        }
    }
    const removeCarouselItemById = function (dataId) {
        const $messageHubCarousel = $('#message-hub-announcements-carousel');
        const $items = $messageHubCarousel.find('.carousel-inner > .item');
        const $itemToRemove = $messageHubCarousel.find(`.carousel-inner > .item[data-id="${dataId}"]`);

        if ($itemToRemove.length === 0) {
            return;
        }

        const indexToRemove = $items.index($itemToRemove);
        const currentIndex = $items.index($items.filter('.active'));

        const announcements = JSON.parse($modal.data("announcements-data") || "[]");
        const updatedAnnouncements = announcements.filter(x => x.Id != dataId);
        if (updatedAnnouncements.length == 1) {
            $('#message-hub-announcements-modal-actions').find('.btn-mark-all-as-read').remove();
            $('#message-hub-announcements-modal-actions').find('.separator-mark-all-as-read').remove();
        }
        $itemToRemove.remove();

        const $updatedItems = $messageHubCarousel.find('.carousel-inner > .item');

        if ($updatedItems.length === 0) {
            $modal.modal('hide');
            return;
        }

        let newIndex = currentIndex;

        if (indexToRemove < currentIndex) {
            newIndex = currentIndex - 1;
        } else if (indexToRemove === currentIndex) {
            newIndex = currentIndex >= $updatedItems.length ? $updatedItems.length - 1 : currentIndex;
        }

        activeItem = updatedAnnouncements[newIndex];

        $modal.data("announcement-ids", updatedAnnouncements.map(x => x.Id).join());
        $modal.data("announcements-data", JSON.stringify(updatedAnnouncements));

        $updatedItems.removeClass('active');
        $updatedItems.eq(newIndex).addClass('active');

        setTitle();
        setReactions();

        const $indicators = $messageHubCarousel.find('.carousel-indicators li');
        if ($indicators.length > 0) {
            $indicators.eq(indexToRemove).remove();
            const $updatedIndicators = $messageHubCarousel.find('.carousel-indicators li');
            $updatedIndicators.removeClass('active');
            $updatedIndicators.eq(newIndex).addClass('active');

            if ($updatedIndicators.length === 1) {
                $messageHubCarousel.find('.carousel-indicators').hide();
                $messageHubCarousel.find('.carousel-control').hide();
            }
        }

    }
    const markAsRead = function (markAll = true) {
        let ids = ($modal.data("announcement-ids").toString() || '').split(",");
        if (!markAll) {
            ids = [`${activeItem?.Id}`];
        }
        if (ids.length > 0) {
            const fd = buildFormData({
                ids: ids,
                targetUrl: window.location.href
            });
            $.ajax({
                url: markAsReadUrl,
                type: "POST",
                contentType: false,
                processData: false,
                data: fd,
                error: function (err, msg) {
                    console.log(err);
                    console.log(msg);
                },
                success: function () {
                    if (markAll) {
                        $modal.data("announcement-ids", "");
                        $modal.modal('hide');
                    } else {
                        removeCarouselItemById(activeItem?.Id);
                    }
                }
            })
        }
    }

    const initSidePanel = function () {
        initDraggingBtn();
        infiniteScrollInit();

        sidePanel.find('.close').on('click', closeSidePanel);
        sidePanel.find('.search-icon').on('click', toggleSearchBar);
        sidePanel.find("input.search_input").on('keydown', function (event) {
            if (event.keyCode == 13) {
                fetchHistories(true);
            }
        });

        sidePanel.find("input.search_input").on('input', function (event) {
            setTimeout(() => fetchHistories(true), 100);
        });

        $(document).on('click', '.preview-announcement-link', function () {
            const id = $(this).data("id");
            const container = $(`#announcement-content-${id}`);

            const content = container.find('.announcement-full-content')[0];
            const subject = container.find('.announcement-subject').text();
            const publicationDate = container.find('.announcement-publication-date').text();
            const createdBy = container.find('.announcement-created-by').text();

            $modal.find('.modal-title').html(subject);
            $modal.find('.modal-title-caption').html(`Created by: ${createdBy}&nbsp;&nbsp;&nbsp;|&nbsp;&nbsp;&nbsp;Published on: ${publicationDate}`);
            $modal.find('.modal-body').html(content);
            $modal.data("announcement-ids", id);
            $modal.data("is-history", true);
            setReactions();

            $modal.modal({
                backdrop: 'static',
                keyboard: false
            });

            sidePanel.css("z-index", "1000");
        });
        $modal.on("hide.bs.modal", function () {
            sidePanel.css("z-index", "10003");
        });
    }

    const toggleSidePanel = function (e) {
        if (sidePanel.hasClass('is-hidden')) {
            sidePanel.removeClass('is-hidden');
            sidePanel.addClass('is-active');
            if (!sidePanel.hasClass("loaded")) {
                fetchHistories();
                sidePanel.addClass("loaded");
            }
        }
        else {
            closeSidePanel();
        }
    }

    const closeSidePanel = function (e) {
        sidePanel.addClass('is-hidden');
        sidePanel.removeClass('is-active');
    }

    const toggleSearchBar = function () {
        const searchBar = sidePanel.find(".search-bar");
        if (searchBar.hasClass('is-active')) {
            searchBar.removeClass('is-active');
        } else {
            searchBar.addClass('is-active');
        }
    }
    const fetchHistories = function (isSearching) {
        if (isSearching) {
            page = 1;
            doneInfiniteScroll = false;
            sidePanel.find('.announcement-item').remove();
        }

        if (isFetchingHistories)
            return;
        if (doneInfiniteScroll)
            return;

        sidePanel.find('.loading-indicator').removeClass('is-hidden');
        $.ajax({
            url: fetchHistoryUrl,
            type: "GET",
            contentType: "application/json; charset=utf-8",
            data: {
                currentUrl: window.location.pathname.replace(/\/$/, ""),
                search: $('.message-hub-slidepanel .search_input').val(),
                page: page
            },
            beforeSend: function () {
                isFetchingHistories = true;
            },
            error: function (err, msg) {
                console.log(err);
                console.log(msg);
            },
            success: function (data) {
                if (data.IsSuccess && data.Payload.Announcements.length > 0) {
                    const announcements = data.Payload.Announcements;
                    if (announcements.length == 0) {
                        return;
                    }
                    sidePanel.find('.no-data').addClass('is-hidden');
                    for (let obj of announcements) {
                        const content = extractContent(obj.Content);
                        const div = `<div class="announcement-item">
                            <div class="announcement-created-time">${obj.TimeAgo}</div>
                            <div class="announcement-title">${obj.Subject}</div>
                            <div class="announcement-content">
                            ${obj.Content}
                            </div>
                            <div class="announcement-other-info">Click <a class="preview-announcement-link" data-id="${obj.Id}">here</a> to view the details</div>
                            <div class="is-hidden" id="announcement-content-${obj.Id}"></div>
                            </div>`;
                        const id = `#announcement-content-${obj.Id}`;

                        const iframe = document.createElement("iframe");
                        iframe.srcdoc = `<!DOCTYPE html>
                        <head>
                            <link rel="stylesheet" href="${ckContentUrl}" type="text/css">
                        </head>
                        <body><div class="ck ck-content">${obj.Content}</div></body>`;

                        const publicationDate = formatDate(toDate(obj.PublicationDate || obj.CreatedDate))
                        const extraInfoDiv = `<div class="announcement-publication-date">${publicationDate}</div>
                                           <div class="announcement-subject">${obj.Subject}</div>
                                           <div class="announcement-created-by">${obj.CreatedBy}</div>
                                           <div class="is-reaction-enabled">${obj.IsReactionEnabled}</div>
                                           <div class="likes">${obj.Likes ?? 0}</div>
                                           <div class="dislikes">${obj.Dislikes ?? 0}</div>
                                           <div class="current-reaction">${obj.CurrentUserReaction}</div>
                        `;

                        const tempDiv = document.createElement("div");
                        tempDiv.className = "announcement-full-content";
                        tempDiv.appendChild(iframe);

                        sidePanel.find('.announcement-container').append(div);
                        sidePanel.find(id).append(extraInfoDiv);
                        sidePanel.find(id).append(tempDiv);
                    }
                }
                else {
                    doneInfiniteScroll = true;
                    if (page == 1)
                        sidePanel.find('.no-data').removeClass('is-hidden');
                }
                page++;
            },
            complete: function () {
                isFetchingHistories = false;
                sidePanel.find('.loading-indicator').addClass('is-hidden');
            }
        })
    }

    const extractContent = function (s) {
        const span = document.createElement('span');
        span.innerHTML = s;
        return span.textContent || span.innerText;
    }

    const infiniteScrollInit = function () {
        $(".announcement-container").scroll(function () {
            checkScroll();
        });
    }

    const checkScroll = function () {
        const mainDiv = $(".announcement-container")[0];
        let isAtBottom;
        if (mainDiv.scrollHeight && mainDiv.scrollTop) {
            isAtBottom = Math.ceil(mainDiv.clientHeight + mainDiv.scrollTop + 100) >= mainDiv.scrollHeight;
        } else {
            isAtBottom = $(window).scrollTop() + $(window).height() === $(mainDiv).height();
        }

        if (isAtBottom && !doneInfiniteScroll) {
            if (!isFetchingHistories)
                fetchHistories();
        }
    }
    const startDragButton = function (e) {
        document.onmousemove = moveButton
        document.onmouseup = closeDragButton
        const ele = widgetButton[0]
        const originalEventX = e.clientX
        const originalEventY = e.clientY
        const originalTartgetX = ele.offsetLeft
        const originalTartgetY = ele.offsetTop
        ele.onmouseup = clickShowHistory

        function moveButton(e) {
            widgetButton.addClass('draggable');
            ele.style.left = `${originalTartgetX + e.clientX - originalEventX}px`
            ele.style.top = `${originalTartgetY + e.clientY - originalEventY}px`
            ele.style.right = ''
            ele.style.bottom = ''
        }
        function closeDragButton() {
            document.onmousemove = null
            document.onMouseup = null
            ele.style.left = ''
            ele.style.right = '5px'
            ele.style.top = `${Math.min(Math.max(0, ele.offsetTop), window.innerHeight - ele.offsetHeight)}px`
            widgetButton.removeClass('draggable');
        }
        function clickShowHistory() {
            if (!widgetButton.hasClass('draggable')) {
                toggleSidePanel();
            }
        }
    }
    const initDraggingBtn = function (opt) {
        widgetButton.on("mousedown", function (e) { startDragButton(e) })

        widgetButton.removeClass('is-hidden')
            .css('position', "fixed")
            .css('bottom', "0")
            .css('right', "5px");
        widgetButton.addClass('first-init');

        const color = $(".feedback")[0] != undefined ? getComputedStyle($(".feedback")[0]).backgroundImage.match(/rgb\([0-9 ,]*\)/g)[0] : '';
        if (color && color != '')
            widgetButton.css('background-color', color);
    }
    init();
})
